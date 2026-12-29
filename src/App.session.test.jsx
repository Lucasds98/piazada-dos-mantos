import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import { AxiosError } from "axios";

import App from "./App";
import http from "./api/http";

// Fluxo completo de sessão (rotas, AuthContext, http.js e telas reais). Só o
// servidor é simulado, no adapter do axios; tokens e dados são fictícios.

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast, Toaster: () => null };
});

jest.mock("./config/maintenance", () => ({
  MODO_MANUTENCAO: true,
  DESTINO_APOS_LOGIN: "/admin",
}));

jest.mock("./contexts/FavoritesContext", () => ({
  FavoritesProvider: ({ children }) => children,
}));
jest.mock("./contexts/CartContext", () => ({
  CartProvider: ({ children }) => children,
}));
jest.mock("./pages/admin/Dashboard", () => () => <p>Conteúdo do painel</p>);
jest.mock("./pages/admin/Orders", () => () => <p>Lista de pedidos</p>);

const USUARIO = { id: 1, nome: "Admin Fictício", perfil: "ADMIN" };
const SENHA = "senha-certa";

let servidor;

// Como o backend: cada login emite um token da versão atual, e o logout
// invalida todos os anteriores
function criarServidor() {
  const estado = { versao: 0, emitidos: 0, falhas: {}, chamadas: [] };

  const valido = (config) =>
    config.headers.Authorization?.startsWith(`Bearer v${estado.versao}-`);

  estado.adapter = async (config) => {
    const rota = config.url;

    estado.chamadas.push(rota);

    const falha = estado.falhas[rota]?.shift();
    const resultado = falha
      ? await falha()
      : {
          "/auth/login": () =>
            JSON.parse(config.data).senha === SENHA
              ? [
                  201,
                  {
                    access_token: `v${estado.versao}-${++estado.emitidos}`,
                    usuario: USUARIO,
                  },
                ]
              : [400, { message: "E-mail ou senha inválidos." }],
          "/auth/me": () =>
            valido(config) ? [200, { usuario: USUARIO }] : [401, {}],
          "/auth/logout": () => {
            if (!valido(config)) return [401, {}];

            estado.versao += 1;
            return [200, {}];
          },
        }[rota]();

    if (!Array.isArray(resultado)) {
      throw new AxiosError("sem resposta", resultado, config);
    }

    const [status, data] = resultado;
    const response = { status, data, statusText: "", headers: {}, config };

    if (status >= 400) {
      throw new AxiosError("erro", "ERR_BAD_REQUEST", config, null, response);
    }

    return response;
  };

  return estado;
}

const tokenValido = () => `v${servidor.versao}-0`;

async function abrir(caminho) {
  window.history.pushState({}, "", caminho);

  const tela = render(<App />);

  await waitFor(() =>
    expect(screen.queryByText("Carregando...")).not.toBeInTheDocument()
  );
  return tela;
}

async function entrar(senha = SENHA) {
  userEvent.type(
    await screen.findByPlaceholderText("Digite seu e-mail"),
    "admin@exemplo.invalid"
  );
  userEvent.type(screen.getByPlaceholderText("Digite sua senha"), senha);
  userEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

const sair = () =>
  userEvent.click(screen.getByRole("button", { name: "Sair" }));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  servidor = criarServidor();
  http.defaults.adapter = servidor.adapter;
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("Sair do painel", () => {
  test("limpa a sessão, invalida o token no servidor e vai para o login", async () => {
    localStorage.setItem("token", tokenValido());
    localStorage.setItem("rememberEmail", "admin@exemplo.invalid");
    await abrir("/admin");

    sair();

    expect(
      await screen.findByRole("button", { name: "Entrar" })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(localStorage.getItem("token")).toBeNull();
    // "Lembrar meu e-mail" é preferência, não sessão
    expect(localStorage.getItem("rememberEmail")).not.toBeNull();
    await waitFor(() => expect(servidor.versao).toBe(1));
  });

  test("depois de sair, o endereço e o voltar não mostram o painel", async () => {
    localStorage.setItem("token", tokenValido());
    await abrir("/admin");
    userEvent.click(screen.getByRole("link", { name: "Pedidos" }));
    await screen.findByText("Lista de pedidos");

    sair();
    await screen.findByRole("button", { name: "Entrar" });

    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toBe("/login"));

    expect(
      await screen.findByRole("button", { name: "Entrar" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Conteúdo do painel")).not.toBeInTheDocument();
  });

  test("página restaurada pelo navegador sem token: volta ao login", async () => {
    localStorage.setItem("token", tokenValido());
    await abrir("/admin");
    expect(screen.getByText("Conteúdo do painel")).toBeInTheDocument();

    localStorage.removeItem("token");
    act(() => {
      window.dispatchEvent(new Event("pageshow"));
    });

    expect(
      await screen.findByRole("button", { name: "Entrar" })
    ).toBeInTheDocument();
  });

  test("novo login funciona na primeira tentativa e abre o início do painel", async () => {
    localStorage.setItem("token", tokenValido());
    await abrir("/admin/orders");

    sair();
    await entrar();

    expect(await screen.findByText("Conteúdo do painel")).toBeInTheDocument();
    expect(servidor.chamadas.filter((c) => c === "/auth/login")).toHaveLength(
      1
    );
  });

  test("logout lento no servidor não derruba o login seguinte", async () => {
    let concluirLogout;

    localStorage.setItem("token", tokenValido());
    await abrir("/admin");
    servidor.falhas["/auth/logout"] = [
      () =>
        new Promise((resolve) => {
          concluirLogout = () => {
            servidor.versao += 1;
            resolve([200, {}]);
          };
        }),
    ];

    sair();
    await entrar();

    // O login espera o logout: se fosse antes, o token novo já nasceria inválido
    expect(servidor.chamadas).not.toContain("/auth/login");

    await act(async () => concluirLogout());

    expect(await screen.findByText("Conteúdo do painel")).toBeInTheDocument();
    await expect(http.get("/auth/me")).resolves.toMatchObject({ status: 200 });
  });
});

describe("Erros não corrompem a sessão", () => {
  test("rota inexistente mantém a sessão; sair e entrar funciona de primeira", async () => {
    const token = tokenValido();

    localStorage.setItem("token", token);

    const { unmount } = await abrir("/admin/rota-que-nao-existe");

    expect(localStorage.getItem("token")).toBe(token);
    unmount();

    await abrir("/admin");
    sair();
    await entrar();

    expect(await screen.findByText("Conteúdo do painel")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  test.each([
    ["404", () => [404, {}]],
    ["500", () => [500, {}]],
    ["rede", () => "ERR_NETWORK"],
    ["timeout", () => "ECONNABORTED"],
  ])(
    "falha %s ao validar a sessão: mantém o token e permite tentar de novo",
    async (_, falha) => {
      const token = tokenValido();

      localStorage.setItem("token", token);
      servidor.falhas["/auth/me"] = [falha];
      await abrir("/admin");

      expect(localStorage.getItem("token")).toBe(token);
      expect(window.location.pathname).toBe("/admin");

      userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

      expect(await screen.findByText("Conteúdo do painel")).toBeInTheDocument();
    }
  );

  test("sessão expirada: vai ao login, entra de primeira e volta à página", async () => {
    localStorage.setItem("token", "v-antigo");
    await abrir("/admin/orders");

    expect(window.location.pathname).toBe("/login");
    expect(localStorage.getItem("token")).toBeNull();

    await entrar();

    expect(await screen.findByText("Lista de pedidos")).toBeInTheDocument();
  });

  test("401 atrasado da sessão anterior não apaga o token novo", async () => {
    let responder;

    localStorage.setItem("token", "v-antigo");
    servidor.falhas["/orders"] = [
      () =>
        new Promise((resolve) => {
          responder = () => resolve([401, {}]);
        }),
    ];

    const atrasada = http.get("/orders").catch((erro) => erro);

    await waitFor(() => expect(responder).toBeDefined());
    localStorage.setItem("token", "token-novo");
    responder();
    await atrasada;

    expect(localStorage.getItem("token")).toBe("token-novo");
  });
});

describe("Mensagens do login", () => {
  test("senha errada: credenciais inválidas, sem criar sessão", async () => {
    await abrir("/login");
    await entrar("senha-errada");

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("E-mail ou senha inválidos.")
    );
    expect(localStorage.getItem("token")).toBeNull();
    expect(window.location.pathname).toBe("/login");
  });

  test.each([
    ["ERR_NETWORK", "Não foi possível conectar ao servidor."],
    ["ECONNABORTED", "O servidor demorou para responder."],
  ])("%s é erro de conexão, não de senha", async (codigo, mensagem) => {
    servidor.falhas["/auth/login"] = [() => codigo];
    await abrir("/login");
    await entrar();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining(mensagem)
      )
    );
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  test("servidor fora do ar (502) não é tratado como senha errada", async () => {
    servidor.falhas["/auth/login"] = [() => [502, "<html></html>"]];
    await abrir("/login");
    await entrar();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining("O servidor não conseguiu concluir o login")
      )
    );
  });

  test("login não depende de uma segunda requisição para abrir o painel", async () => {
    await abrir("/login");
    servidor.falhas["/auth/me"] = [() => "ERR_NETWORK"];
    await entrar();

    expect(await screen.findByText("Conteúdo do painel")).toBeInTheDocument();
  });
});
