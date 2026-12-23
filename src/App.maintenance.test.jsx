import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import App from "./App";

import http from "./api/http";
import { useAuthContext } from "./contexts/AuthContext";

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast, Toaster: () => null };
});

// App em modo manutenção (como no build de produção)
jest.mock("./config/maintenance", () => ({
  MODO_MANUTENCAO: true,
  DESTINO_APOS_LOGIN: "/admin",
}));

jest.mock("./api/http", () => {
  const pendente = () => new Promise(() => {});

  return {
    __esModule: true,
    default: {
      get: jest.fn(pendente),
      post: jest.fn(pendente),
      put: jest.fn(pendente),
      patch: jest.fn(pendente),
      delete: jest.fn(pendente),
    },
  };
});

jest.mock("./contexts/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuthContext: jest.fn(),
}));

jest.mock("./contexts/FavoritesContext", () => ({
  FavoritesProvider: ({ children }) => children,
}));

jest.mock("./contexts/CartContext", () => ({
  CartProvider: ({ children }) => children,
}));

jest.mock("./components/auth/AuthLayout", () => ({ title, children }) => (
  <div>
    <p data-testid="auth-titulo">{title}</p>
    {children}
  </div>
));

jest.mock("./layouts/AdminLayout", () => {
  const { Outlet } = jest.requireActual("react-router-dom");

  return function AdminLayoutStub() {
    return (
      <div>
        <p>Layout do painel</p>
        <Outlet />
      </div>
    );
  };
});

jest.mock("./pages/admin/Dashboard", () => () => <p>Dashboard do admin</p>);

const TITULO = "Estamos preparando um novo manto para você!";

const VISITANTE = { isAuthenticated: false, loading: false, user: null };
const CLIENTE = {
  isAuthenticated: true,
  loading: false,
  user: { id: 2, perfil: "CUSTOMER" },
};
const ADMIN = {
  isAuthenticated: true,
  loading: false,
  user: { id: 1, perfil: "ADMIN" },
};

let auth;
const login = jest.fn();

function abrir(caminho) {
  window.history.pushState({}, "", caminho);
  render(<App />);
}

function chamadasHttp() {
  return Object.values(http).reduce(
    (total, fn) => total + fn.mock.calls.length,
    0
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  auth = VISITANTE;
  login.mockImplementation(async () => {
    auth = ADMIN;
  });
  useAuthContext.mockImplementation(() => ({ ...auth, login }));
});

describe("rotas públicas mostram a página temporária", () => {
  test.each([
    "/",
    "/produto/91",
    "/categoria/retro",
    "/marca/nike",
    "/futebol/brasil",
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense",
    "/buscar?q=flamengo",
    "/favoritos",
    "/carrinho",
    "/checkout",
    "/pedido-confirmado/1",
    "/pedidos",
    "/pedidos/1",
    "/minha-conta/dados",
    "/register",
    "/rota-que-nao-existe",
    "/admin/rota-inexistente",
  ])("%s", (caminho) => {
    abrir(caminho);

    expect(
      screen.getByRole("heading", { level: 1, name: TITULO })
    ).toBeInTheDocument();
    expect(screen.queryByText("Layout do painel")).not.toBeInTheDocument();
    // Nenhuma página da loja é montada: nenhuma chamada à API
    expect(chamadasHttp()).toBe(0);
    // Continua no endereço pedido (sem redirecionar para a loja)
    expect(window.location.pathname).toBe(caminho.split("?")[0]);
  });

  test("cliente logado também vê a página temporária no carrinho", () => {
    auth = CLIENTE;

    abrir("/carrinho");

    expect(screen.getByRole("heading", { name: TITULO })).toBeInTheDocument();
    expect(chamadasHttp()).toBe(0);
  });
});

describe("login e recuperação de senha continuam disponíveis", () => {
  test("login sem o link de cadastro", () => {
    abrir("/login");

    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Criar conta" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Ainda não possui uma conta/)).toBeNull();
  });

  test("esqueci minha senha", () => {
    abrir("/forgot-password");

    expect(screen.getByTestId("auth-titulo")).toHaveTextContent(
      "Esqueceu sua senha?"
    );
  });

  test("redefinir senha (link do e-mail)", () => {
    abrir("/reset-password?token=token-de-teste");

    expect(screen.getByTestId("auth-titulo")).toHaveTextContent("Nova senha");
  });

  test("login sem origem leva o administrador ao painel", async () => {
    abrir("/login");

    userEvent.type(
      screen.getByPlaceholderText("Digite seu e-mail"),
      "admin@piazada-teste.invalid"
    );
    userEvent.type(
      screen.getByPlaceholderText("Digite sua senha"),
      "Teste@1234"
    );
    userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByText("Dashboard do admin")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/admin");
  });
});

describe("painel administrativo", () => {
  test("administrador autenticado acessa /admin", () => {
    auth = ADMIN;

    abrir("/admin");

    expect(screen.getByText("Layout do painel")).toBeInTheDocument();
    expect(screen.getByText("Dashboard do admin")).toBeInTheDocument();
  });

  test("administrador logado que abre /login vai para o painel", () => {
    auth = ADMIN;

    abrir("/login");

    expect(screen.getByText("Dashboard do admin")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/admin");
  });

  test("visitante em /admin é levado ao login e volta ao painel depois", async () => {
    abrir("/admin/orders");

    expect(window.location.pathname).toBe("/login");
    expect(screen.queryByText("Layout do painel")).not.toBeInTheDocument();

    userEvent.type(
      screen.getByPlaceholderText("Digite seu e-mail"),
      "admin@piazada-teste.invalid"
    );
    userEvent.type(
      screen.getByPlaceholderText("Digite sua senha"),
      "Teste@1234"
    );
    userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByText("Layout do painel")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/admin/orders");
  });

  test("cliente comum não acessa o painel: vê a página temporária", () => {
    auth = CLIENTE;

    abrir("/admin");

    expect(screen.queryByText("Layout do painel")).not.toBeInTheDocument();
    expect(screen.queryByText("Dashboard do admin")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: TITULO })).toBeInTheDocument();
  });
});
