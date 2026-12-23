import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import GuestRoute from "./GuestRoute";

import { useAuthContext } from "../../contexts/AuthContext";

jest.mock("../../contexts/AuthContext", () => ({ useAuthContext: jest.fn() }));

function Destino() {
  const location = useLocation();

  return <p>Destino: {`${location.pathname}${location.search}`}</p>;
}

function renderLogin(entry) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestRoute>
              <p>Formulário de login</p>
            </GuestRoute>
          }
        />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

test("visitante vê o formulário de login", () => {
  useAuthContext.mockReturnValue({ isAuthenticated: false, loading: false });

  renderLogin({
    pathname: "/login",
    state: { from: { pathname: "/produto/92" } },
  });

  expect(screen.getByText("Formulário de login")).toBeInTheDocument();
});

test("usuário logado volta para a página de origem", () => {
  useAuthContext.mockReturnValue({ isAuthenticated: true, loading: false });

  renderLogin({
    pathname: "/login",
    state: { from: { pathname: "/produto/92", search: "?cor=azul" } },
  });

  expect(screen.getByText("Destino: /produto/92?cor=azul")).toBeInTheDocument();
});

test("usuário logado sem origem vai para o início", () => {
  useAuthContext.mockReturnValue({ isAuthenticated: true, loading: false });

  renderLogin("/login");

  expect(screen.getByText("Destino: /")).toBeInTheDocument();
});

test("origem externa é ignorada", () => {
  useAuthContext.mockReturnValue({ isAuthenticated: true, loading: false });

  renderLogin({ pathname: "/login", state: { from: "//site-externo.com" } });

  expect(screen.getByText("Destino: /")).toBeInTheDocument();
});

test("enquanto carrega o usuário, não redireciona", () => {
  useAuthContext.mockReturnValue({ isAuthenticated: false, loading: true });

  renderLogin("/login");

  expect(screen.getByText("Carregando...")).toBeInTheDocument();
});
