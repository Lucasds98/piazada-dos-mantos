import { renderHook, waitFor } from "@testing-library/react";

import useProduct, { isValidProductId } from "./useProduct";

import { getProduct } from "../../api/products";

jest.mock("../../api/products", () => ({ getProduct: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

test.each(["abc", "1.5", "-1", "0", "01", "92abc", " "])(
  "id inválido %p não chama a API e resulta em produto inexistente",
  async (id) => {
    const { result } = renderHook(() => useProduct(id));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(getProduct).not.toHaveBeenCalled();
    expect(result.current.product).toBeNull();
    expect(result.current.error).toBeNull();
  }
);

test("id válido carrega o produto", async () => {
  getProduct.mockResolvedValue({ id: 92, nome: "Camisa" });

  const { result } = renderHook(() => useProduct("92"));

  await waitFor(() => expect(result.current.loading).toBe(false));

  expect(getProduct).toHaveBeenCalledWith("92");
  expect(result.current.product).toEqual({ id: 92, nome: "Camisa" });
  expect(result.current.error).toBeNull();
});

test("erro da API é mantido (a página decide a mensagem)", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});

  const erro = { response: { status: 404 } };
  getProduct.mockRejectedValue(erro);

  const { result } = renderHook(() => useProduct("99999"));

  await waitFor(() => expect(result.current.loading).toBe(false));

  expect(result.current.product).toBeNull();
  expect(result.current.error).toBe(erro);

  console.error.mockRestore();
});

test("isValidProductId aceita apenas inteiros positivos", () => {
  expect(isValidProductId("1")).toBe(true);
  expect(isValidProductId("133")).toBe(true);
  expect(isValidProductId(92)).toBe(true);

  expect(isValidProductId(undefined)).toBe(false);
  expect(isValidProductId("")).toBe(false);
  expect(isValidProductId("1e3")).toBe(false);
});
