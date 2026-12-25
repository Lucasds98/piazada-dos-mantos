import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Users from "./index";
import { getAdminUsers } from "../../../api/adminUsers";

// Sem API real: dados fictícios no formato do GET /api/admin/users
jest.mock("../../../api/adminUsers", () => ({ getAdminUsers: jest.fn() }));

function usuario(id) {
  return {
    id,
    nome: `Cliente Fictício ${String(id).padStart(2, "0")}`,
    email: `cliente${id}@teste.invalid`,
    telefone: null,
    perfil: "CUSTOMER",
    ativo: true,
    pedidos: 0,
    createdAt: "2026-12-01T10:00:00.000Z",
  };
}

function pagina({ page = 1, limit = 20, total = 45 } = {}) {
  const inicio = (page - 1) * limit;
  const fim = Math.min(inicio + limit, total);
  return {
    items: Array.from({ length: Math.max(0, fim - inicio) }, (_, i) =>
      usuario(inicio + i + 1)
    ),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const montar = (url = "/admin/users") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Users />
    </MemoryRouter>
  );

const skeleton = () => screen.queryByText("Carregando usuários...");

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getAdminUsers.mockImplementation((params) =>
    Promise.resolve(pagina({ page: params.page }))
  );
});

afterEach(() => {
  console.error.mockRestore();
});

describe("Usuários (admin) — skeleton e atualização", () => {
  test("1º carregamento: mesmo skeleton (5 barras), agora com role=status", async () => {
    const resposta = adiado();
    getAdminUsers.mockReturnValueOnce(resposta.promise);

    const { container } = montar();

    const regiao = screen.getByRole("status");
    expect(regiao).toHaveTextContent("Carregando usuários...");
    expect(regiao).toHaveClass("admin-users-skeleton");
    expect(regiao.querySelectorAll(".mantos-skeleton")).toHaveLength(5);
    expect(
      screen.getByPlaceholderText("Nome, e-mail ou CPF...")
    ).toBeInTheDocument();

    await act(async () => {
      resposta.resolve(pagina());
    });

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.getByText("Cliente Fictício 01")).toBeInTheDocument();
    expect(container.querySelector(".admin-users-resultado")).not.toHaveClass(
      "carregando"
    );
  });

  test("trocar de página: skeleton só no lugar da tabela; filtros, contador e paginação ficam", async () => {
    montar();
    await screen.findByText("Cliente Fictício 01");

    const resposta = adiado();
    getAdminUsers.mockReturnValueOnce(resposta.promise);
    userEvent.click(screen.getByRole("button", { name: "Próxima página" }));

    expect(
      await screen.findByText("Carregando usuários...")
    ).toBeInTheDocument();
    expect(screen.queryByText("Cliente Fictício 01")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Filtrar por perfil")).toBeInTheDocument();
    expect(screen.getByText("45 usuários")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Paginação" })
    ).toBeInTheDocument();

    await act(async () => {
      resposta.resolve(pagina({ page: 2 }));
    });

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.getByText("Cliente Fictício 21")).toBeInTheDocument();
  });

  test("alterar filtro: skeleton até a resposta", async () => {
    montar();
    await screen.findByText("Cliente Fictício 01");

    const resposta = adiado();
    getAdminUsers.mockReturnValueOnce(resposta.promise);
    userEvent.selectOptions(
      screen.getByLabelText("Filtrar por perfil"),
      "ADMIN"
    );

    expect(
      await screen.findByText("Carregando usuários...")
    ).toBeInTheDocument();

    await act(async () => {
      resposta.resolve(pagina({ total: 2 }));
    });
    expect(skeleton()).not.toBeInTheDocument();
  });

  test("resposta atrasada de uma página antiga é descartada", async () => {
    montar();
    await screen.findByText("Cliente Fictício 01");

    const antiga = adiado();
    getAdminUsers.mockReturnValueOnce(antiga.promise);
    userEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    await screen.findByText("Carregando usuários...");

    // Página 3 responde primeiro
    userEvent.click(screen.getByRole("button", { name: "3" }));
    expect(await screen.findByText("Cliente Fictício 41")).toBeInTheDocument();

    await act(async () => {
      antiga.resolve(pagina({ page: 2 }));
    });

    expect(screen.getByText("Cliente Fictício 41")).toBeInTheDocument();
    expect(screen.queryByText("Cliente Fictício 21")).not.toBeInTheDocument();
  });

  test("erro: mensagem sem skeleton; 'Tentar novamente' recarrega", async () => {
    getAdminUsers.mockRejectedValueOnce(new Error("Network Error"));

    montar();

    const botao = await screen.findByRole("button", {
      name: "Tentar novamente",
    });
    expect(skeleton()).not.toBeInTheDocument();

    userEvent.click(botao);
    expect(await screen.findByText("Cliente Fictício 01")).toBeInTheDocument();
  });

  test("lista vazia: mensagem própria, sem skeleton", async () => {
    getAdminUsers.mockResolvedValue(pagina({ total: 0 }));

    montar();

    expect(
      await screen.findByText("Nenhum usuário cadastrado.")
    ).toBeInTheDocument();
    expect(skeleton()).not.toBeInTheDocument();
  });

  test("busca com debounce continua: uma consulta depois da pausa", async () => {
    montar();
    await screen.findByText("Cliente Fictício 01");
    const antes = getAdminUsers.mock.calls.length;

    userEvent.type(
      screen.getByPlaceholderText("Nome, e-mail ou CPF..."),
      "abc"
    );

    await waitFor(() =>
      expect(getAdminUsers.mock.calls.length).toBe(antes + 1)
    );
    expect(getAdminUsers.mock.calls.at(-1)[0]).toMatchObject({
      busca: "abc",
      page: 1,
    });
  });
});
