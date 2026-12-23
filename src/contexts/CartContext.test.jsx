import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import toast from "react-hot-toast";

import { CartProvider } from "./CartContext";
import useCart from "../hooks/useCart";

import * as cartApi from "../api/cart";
import { useAuthContext } from "./AuthContext";

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast };
});

jest.mock("./AuthContext", () => ({ useAuthContext: jest.fn() }));
jest.mock("../api/cart", () => ({
  getCart: jest.fn(),
  addCartItem: jest.fn(),
  updateCartItem: jest.fn(),
  removeCartItem: jest.fn(),
  clearCart: jest.fn(),
}));

const CARRINHO = {
  id: 1,
  items: [
    {
      id: 7,
      productSizeId: 11,
      modoVenda: "PRONTA_ENTREGA",
      quantidade: 2,
    },
  ],
  quantidadeTotal: 2,
  subtotal: 319.98,
};

let api;

function Sonda() {
  api = useCart();

  return <p>Itens: {api.items.length}</p>;
}

function renderCart() {
  render(
    <MemoryRouter>
      <CartProvider>
        <Sonda />
      </CartProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});

  useAuthContext.mockReturnValue({
    user: { id: 265 },
    isAuthenticated: true,
    loading: false,
  });
  cartApi.getCart.mockResolvedValue(CARRINHO);
});

afterEach(() => {
  console.error.mockRestore();
});

test("recusa 409 da API mostra a mensagem do servidor e mantém o carrinho", async () => {
  const mensagem =
    "Estoque insuficiente para o tamanho M. Disponível: 4 (já no carrinho: 2).";

  cartApi.addCartItem.mockRejectedValue({
    response: { status: 409, data: { statusCode: 409, message: mensagem } },
  });

  renderCart();

  expect(await screen.findByText("Itens: 1")).toBeInTheDocument();

  let resultado;

  await act(async () => {
    resultado = await api.addItem({ productSizeId: 11, quantidade: 3 });
  });

  expect(resultado).toBeNull();
  expect(toast.error).toHaveBeenCalledWith(mensagem, { id: "cart-feedback" });
  expect(screen.getByText("Itens: 1")).toBeInTheDocument();
  expect(api.items).toEqual(CARRINHO.items);
});

test("adição aceita substitui os itens pelo carrinho devolvido pela API", async () => {
  const atualizado = {
    ...CARRINHO,
    items: [{ ...CARRINHO.items[0], quantidade: 3 }],
    quantidadeTotal: 3,
  };

  cartApi.addCartItem.mockResolvedValue(atualizado);

  renderCart();

  await screen.findByText("Itens: 1");

  await act(async () => {
    await api.addItem({ productSizeId: 11, quantidade: 1 });
  });

  await waitFor(() => expect(api.items[0].quantidade).toBe(3));
  expect(toast.success).toHaveBeenCalledWith(
    "Produto adicionado ao carrinho.",
    { id: "cart-feedback" }
  );
});
