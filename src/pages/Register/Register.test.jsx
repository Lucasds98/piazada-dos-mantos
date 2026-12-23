import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import toast from "react-hot-toast";

import Register from "./Register";

import { useAuthContext } from "../../contexts/AuthContext";

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast };
});

jest.mock("../../contexts/AuthContext", () => ({ useAuthContext: jest.fn() }));

// O layout de autenticação não é o alvo do teste
jest.mock("../../components/auth/AuthLayout", () => ({ children }) => (
  <div>{children}</div>
));

const register = jest.fn();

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

function renderCadastro(entry) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Destino nome="Login" />} />
        <Route path="*" element={<Destino nome="Página" />} />
      </Routes>
    </MemoryRouter>
  );
}

// Os rótulos do Input/PasswordInput não são associados aos campos
// (limitação já existente): texto pelo papel, senha pelo tipo
const camposSenha = () =>
  // eslint-disable-next-line testing-library/no-node-access
  document.querySelectorAll('input[type="password"]');

function preencher() {
  const [nome, email] = screen.getAllByRole("textbox");

  userEvent.type(nome, "Cliente Ficticio");
  userEvent.type(email, "ficticio@piazada-teste.invalid");
  userEvent.type(camposSenha()[0], "Teste@1234");

  // "Confirmar senha" só aparece depois que a senha é digitada
  userEvent.type(camposSenha()[1], "Teste@1234");
}

const origem = (from) => ({ pathname: "/register", state: { from } });

beforeEach(() => {
  jest.clearAllMocks();
  register.mockResolvedValue(undefined);
  useAuthContext.mockReturnValue({ register });
});

test("cadastro bem-sucedido volta para a página de origem", async () => {
  renderCadastro(origem({ pathname: "/produto/92", search: "" }));

  preencher();
  userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

  expect(await screen.findByText("Página: /produto/92")).toBeInTheDocument();
  expect(register).toHaveBeenCalledWith({
    nome: "Cliente Ficticio",
    email: "ficticio@piazada-teste.invalid",
    senha: "Teste@1234",
  });
});

test("origem com busca é preservada", async () => {
  renderCadastro(origem({ pathname: "/buscar", search: "?q=retro" }));

  preencher();
  userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

  expect(
    await screen.findByText("Página: /buscar?q=retro")
  ).toBeInTheDocument();
});

test("cadastro sem origem vai para o início", async () => {
  renderCadastro("/register");

  preencher();
  userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

  expect(await screen.findByText("Página: /")).toBeInTheDocument();
});

test.each(["//site-externo.com", "https://site-externo.com", "/login"])(
  "origem insegura ou de autenticação %p vai para o início",
  async (from) => {
    renderCadastro(origem(from));

    preencher();
    userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByText("Página: /")).toBeInTheDocument();
  }
);

test("erro no cadastro mantém a página e mostra a mensagem", async () => {
  register.mockRejectedValue({
    response: { data: { message: "E-mail já cadastrado." } },
  });

  renderCadastro(origem({ pathname: "/produto/92", search: "" }));

  preencher();
  userEvent.click(screen.getByRole("button", { name: "Criar conta" }));

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("E-mail já cadastrado.")
  );
  expect(screen.queryByText(/^Página:/)).not.toBeInTheDocument();
});

test("link Entrar agora leva a origem para o login", () => {
  renderCadastro(origem({ pathname: "/buscar", search: "?q=retro" }));

  userEvent.click(screen.getByRole("link", { name: "Entrar agora" }));

  expect(
    screen.getByText("Login: /login (origem /buscar?q=retro)")
  ).toBeInTheDocument();
});
