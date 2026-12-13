import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import HeaderActions from "./HeaderActions";

const mockOpenDrawer = jest.fn();
let mockCart = { quantidadeTotal: 0, openDrawer: mockOpenDrawer };
let mockFavorites = { favorites: [] };

jest.mock("../../../hooks/useCart", () => () => mockCart);
jest.mock("../../../hooks/useFavorites", () => () => mockFavorites);
jest.mock("../../../hooks/useAuth", () => () => ({ user: null }));

function renderActions() {
  return render(
    <MemoryRouter>
      <HeaderActions />
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockOpenDrawer.mockClear();
  mockCart = { quantidadeTotal: 0, openDrawer: mockOpenDrawer };
  mockFavorites = { favorites: [] };
});

test("não aninha controles interativos (link/botão dentro de link/botão)", () => {
  const { container } = renderActions();

  expect(
    container.querySelectorAll("a a, a button, button a, button button")
  ).toHaveLength(0);
});

test("cada ação tem um único controle acessível", () => {
  renderActions();

  expect(screen.getAllByRole("link", { name: "Favoritos" })).toHaveLength(1);
  expect(screen.getAllByRole("link", { name: "Entrar" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Carrinho" })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Favoritos" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
});

test("preserva os destinos de Favoritos e Entrar", () => {
  renderActions();

  expect(screen.getByRole("link", { name: "Favoritos" })).toHaveAttribute(
    "href",
    "/favoritos"
  );
  expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute(
    "href",
    "/login"
  );
});

test("o botão do carrinho abre a gaveta", () => {
  renderActions();

  fireEvent.click(screen.getByRole("button", { name: "Carrinho" }));

  expect(mockOpenDrawer).toHaveBeenCalledTimes(1);
});

test("exibe os contadores de favoritos e do carrinho", () => {
  mockCart = { quantidadeTotal: 3, openDrawer: mockOpenDrawer };
  mockFavorites = { favorites: [{ id: 1 }, { id: 2 }] };

  renderActions();

  expect(screen.getByText("3")).toBeInTheDocument();
  expect(screen.getByText("2")).toBeInTheDocument();
});
