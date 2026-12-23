import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Login from "./Login";

import { useAuthContext } from "../../contexts/AuthContext";

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast };
});

jest.mock("../../contexts/AuthContext", () => ({ useAuthContext: jest.fn() }));

jest.mock("../../components/auth/AuthLayout", () => ({ children }) => (
  <div>{children}</div>
));

const login = jest.fn();

function Destino({ nome }) {
  const location = useLocation();
  const from = location.state?.from;

  return (
    <p>
      {nome}: {location.pathname}
      {location.search}
      {from ? ` (origem ${from.pathname}${from.search ?? ""})` : ""}
    </p>
  );
}

function renderLogin(entry) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Destino nome="Cadastro" />} />
        <Route path="*" element={<Destino nome="Página" />} />
      </Routes>
    </MemoryRouter>
  );
}

const ORIGEM = {
  pathname: "/login",
  state: { from: { pathname: "/buscar", search: "?q=retro" } },
};

beforeEach(() => {
  jest.clearAllMocks();
  login.mockResolvedValue(undefined);
  useAuthContext.mockReturnValue({ login });
});

test("link Criar conta leva a origem para o cadastro", () => {
  renderLogin(ORIGEM);

  userEvent.click(screen.getByRole("link", { name: "Criar conta" }));

  expect(
    screen.getByText("Cadastro: /register (origem /buscar?q=retro)")
  ).toBeInTheDocument();
});

test("sem origem, Criar conta abre o cadastro sem origem", () => {
  renderLogin("/login");

  userEvent.click(screen.getByRole("link", { name: "Criar conta" }));

  expect(screen.getByText("Cadastro: /register")).toBeInTheDocument();
});

test("login bem-sucedido volta para a origem", async () => {
  renderLogin(ORIGEM);

  userEvent.type(
    screen.getByPlaceholderText("Digite seu e-mail"),
    "ficticio@piazada-teste.invalid"
  );
  userEvent.type(screen.getByPlaceholderText("Digite sua senha"), "Teste@1234");
  userEvent.click(screen.getByRole("button", { name: "Entrar" }));

  expect(
    await screen.findByText("Página: /buscar?q=retro")
  ).toBeInTheDocument();
  expect(login).toHaveBeenCalledWith(
    "ficticio@piazada-teste.invalid",
    "Teste@1234"
  );
});
