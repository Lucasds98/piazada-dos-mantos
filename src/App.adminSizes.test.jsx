import { render, screen } from "@testing-library/react";

import App from "./App";

import { useAuthContext } from "./contexts/AuthContext";

// Mesma montagem do App.maintenance.test: só a proteção da rota é o alvo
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

jest.mock("./pages/admin/Settings", () => () => <p>Tela de tamanhos</p>);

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

function abrir(caminho) {
  window.history.pushState({}, "", caminho);
  render(<App />);
}

beforeEach(() => {
  jest.clearAllMocks();
  useAuthContext.mockImplementation(() => ({ ...auth, login: jest.fn() }));
});

describe("/admin/sizes", () => {
  test("administrador é levado às grades, em Configurações", () => {
    auth = ADMIN;

    abrir("/admin/sizes");

    expect(screen.getByText("Layout do painel")).toBeInTheDocument();
    expect(screen.getByText("Tela de tamanhos")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/admin/settings");
    expect(window.location.hash).toBe("#grades-de-tamanhos");
  });

  test("visitante é levado ao login", () => {
    auth = VISITANTE;

    abrir("/admin/sizes");

    expect(window.location.pathname).toBe("/login");
    expect(screen.queryByText("Tela de tamanhos")).not.toBeInTheDocument();
  });

  test("cliente comum não acessa a tela", () => {
    auth = CLIENTE;

    abrir("/admin/sizes");

    expect(screen.queryByText("Layout do painel")).not.toBeInTheDocument();
    expect(screen.queryByText("Tela de tamanhos")).not.toBeInTheDocument();
    expect(window.location.pathname).not.toBe("/admin/sizes");
  });
});
