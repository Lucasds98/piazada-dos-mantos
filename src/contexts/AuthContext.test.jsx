import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AuthProvider, useAuthContext } from "./AuthContext";

import * as authApi from "../api/auth";

jest.mock("../api/auth", () => ({
  me: jest.fn(),
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
}));

function Sessao() {
  const { user, loading, logout } = useAuthContext();

  if (loading) return <p>Carregando</p>;

  return (
    <>
      <p>{user ? `Logado: ${user.nome}` : "Visitante"}</p>
      <button type="button" onClick={logout}>
        Sair
      </button>
    </>
  );
}

function renderSessao() {
  render(
    <AuthProvider>
      <Sessao />
    </AuthProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  authApi.me.mockResolvedValue({ usuario: { id: 7, nome: "Ana" } });
});

describe("logout", () => {
  test("encerra a sessão no servidor com o token atual e sai na hora", async () => {
    authApi.logout.mockResolvedValue({ message: "Sessão encerrada." });
    localStorage.setItem("token", "token-atual");

    renderSessao();

    expect(await screen.findByText("Logado: Ana")).toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Sair" }));

    expect(screen.getByText("Visitante")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
    expect(authApi.logout).toHaveBeenCalledTimes(1);
    expect(authApi.logout).toHaveBeenCalledWith("token-atual");
  });

  test("falha na chamada de logout: o token é apagado mesmo assim", async () => {
    const erro = new Error("Network Error");

    jest.spyOn(console, "error").mockImplementation(() => {});
    authApi.logout.mockRejectedValue(erro);
    localStorage.setItem("token", "token-atual");

    renderSessao();

    await screen.findByText("Logado: Ana");

    userEvent.click(screen.getByRole("button", { name: "Sair" }));

    expect(localStorage.getItem("token")).toBeNull();
    expect(screen.getByText("Visitante")).toBeInTheDocument();
    await waitFor(() =>
      expect(console.error).toHaveBeenCalledWith(
        "Erro ao encerrar a sessão no servidor:",
        erro
      )
    );

    console.error.mockRestore();
  });

  test("sem token salvo: não chama o servidor", async () => {
    renderSessao();

    await screen.findByText("Visitante");

    userEvent.click(screen.getByRole("button", { name: "Sair" }));

    expect(authApi.logout).not.toHaveBeenCalled();
    expect(screen.getByText("Visitante")).toBeInTheDocument();
  });
});
