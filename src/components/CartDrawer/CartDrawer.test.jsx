import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";

import CartDrawer from "./CartDrawer";

import useCart from "../../hooks/useCart";

jest.mock("../../hooks/useCart", () => jest.fn());

const ITEM = {
  id: 7,
  productId: 3,
  quantidade: 1,
  modoVenda: "SOB_ENCOMENDA",
  prazoDias: 30,
  valorUnitario: 100,
  valorTotal: 100,
  product: { nome: "Camisa Teste" },
  variant: null,
  tamanho: { nome: "M" },
};

const closeDrawer = jest.fn();

function Rota() {
  return <output data-testid="rota">{useLocation().pathname}</output>;
}

function setup(item = ITEM) {
  closeDrawer.mockClear();
  useCart.mockReturnValue({
    items: [item],
    quantidadeTotal: 1,
    subtotal: 100,
    loading: false,
    error: null,
    busy: false,
    drawerOpen: true,
    isAuthenticated: true,
    isItemPending: () => false,
    closeDrawer,
    updateItem: jest.fn(),
    removeItem: jest.fn(),
    refreshCart: jest.fn(),
  });

  render(
    <MemoryRouter initialEntries={["/"]}>
      <CartDrawer />
      <Rota />
    </MemoryRouter>
  );
}

test.each(["Finalizar Compra", "Ver Carrinho"])(
  "%s leva a /carrinho e fecha o carrinho lateral",
  async (nome) => {
    setup();

    await userEvent.click(screen.getByRole("link", { name: nome }));

    expect(screen.getByTestId("rota")).toHaveTextContent(/^\/carrinho$/);
    expect(closeDrawer).toHaveBeenCalledTimes(1);
  }
);

test("item com aviso continua bloqueando a finalização", () => {
  setup({ ...ITEM, indisponivel: true });

  expect(
    screen.getByRole("button", { name: "Finalizar Compra" })
  ).toBeDisabled();
});
