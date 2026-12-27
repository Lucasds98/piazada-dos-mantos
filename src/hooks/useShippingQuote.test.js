import { act, renderHook, waitFor } from "@testing-library/react";

import useShippingQuote from "./useShippingQuote";
import { quoteShipping } from "../api/shipping";

jest.mock("../api/shipping", () => ({ quoteShipping: jest.fn() }));
jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { error: jest.fn() },
}));

const ITEMS = [{ id: 1, quantidade: 1, valorUnitario: 100 }];
const ENDERECO = {
  id: 4,
  endereco: "Rua A",
  numero: "10",
  bairro: "Centro",
  cidade: "Curitiba",
  estado: "PR",
};
const CALCULADO = { resultado: "CALCULADO", frete: 10, total: 110 };

function montar(endereco = null) {
  return renderHook(
    ({ destino }) => useShippingQuote(ITEMS, { endereco: destino }),
    { initialProps: { destino: endereco } }
  );
}

async function calcular(result) {
  act(() => result.current.setCep("80010000"));
  await act(async () => {
    await result.current.calcular();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
});

test("CALCULADO: libera a cotação", async () => {
  quoteShipping.mockResolvedValue(CALCULADO);
  const { result } = montar(ENDERECO);

  await calcular(result);

  expect(result.current.cotacao).toMatchObject(CALCULADO);
  expect(result.current.semValor).toBeNull();
  expect(result.current.cobertura).toBeNull();
});

test("carrinho: envia só o CEP e recebe a cobertura, que não é cotação", async () => {
  quoteShipping.mockResolvedValue({ resultado: "COBERTO", frete: null });
  const { result } = montar();

  await calcular(result);

  expect(quoteShipping).toHaveBeenCalledWith("80010000", null);
  expect(result.current.cobertura).toMatchObject({ resultado: "COBERTO" });
  expect(result.current.cotacao).toBeNull();
  expect(result.current.semValor).toBeNull();
});

test("mudar a quantidade: nenhuma chamada nova; a cobertura vale, a cotação não", async () => {
  for (const [endereco, data, campo, vale] of [
    [null, { resultado: "COBERTO" }, "cobertura", true],
    [ENDERECO, CALCULADO, "cotacao", false],
  ]) {
    quoteShipping.mockClear();
    quoteShipping.mockResolvedValue(data);
    const { result, rerender } = renderHook(
      ({ items }) => useShippingQuote(items, { endereco }),
      { initialProps: { items: ITEMS } }
    );

    await calcular(result);
    expect(result.current[campo]).not.toBeNull();

    rerender({ items: [{ ...ITEMS[0], quantidade: 2 }] });

    expect(Boolean(result.current[campo])).toBe(vale);
    expect(quoteShipping).toHaveBeenCalledTimes(1);
  }
});

test.each(["A_COMBINAR", "OUTRA_CIDADE"])(
  "%s: não é cotação (não libera a compra) e vai para semValor",
  async (resultado) => {
    quoteShipping.mockResolvedValue({ resultado, frete: null, total: null });
    const { result } = montar();

    await calcular(result);

    expect(result.current.cotacao).toBeNull();
    expect(result.current.semValor).toMatchObject({ resultado });
  }
);

test("resposta sem resultado conhecido não libera a compra", async () => {
  quoteShipping.mockResolvedValue({ frete: 10, total: 110 });
  const { result } = montar();

  await calcular(result);

  expect(result.current.cotacao).toBeNull();
  expect(result.current.semValor).toBeNull();
});

test("checkout: envia o endereço; outro número com o mesmo CEP descarta a cotação", async () => {
  quoteShipping.mockResolvedValue(CALCULADO);
  const { result, rerender } = montar(ENDERECO);

  await calcular(result);

  expect(quoteShipping).toHaveBeenCalledWith("80010000", 4);
  expect(result.current.cotacao).not.toBeNull();

  rerender({ destino: { ...ENDERECO, numero: "9000" } });

  expect(result.current.cotacao).toBeNull();
});

test("resposta que chega depois da troca de endereço é descartada", async () => {
  let responder;
  quoteShipping.mockReturnValue(
    new Promise((resolve) => {
      responder = resolve;
    })
  );
  const { result, rerender } = montar(ENDERECO);

  act(() => result.current.setCep("80010000"));
  act(() => {
    result.current.calcular();
  });
  rerender({ destino: { ...ENDERECO, id: 5 } });
  await act(async () => responder(CALCULADO));

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.cotacao).toBeNull();
});

test("limite de consultas (429): mostra a espera e mantém a cotação válida", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const mensagem = "Aguarde 5 segundos e tente novamente.";
  quoteShipping.mockResolvedValueOnce(CALCULADO).mockRejectedValue({
    response: { status: 429, data: { message: mensagem } },
  });
  const { result } = montar(ENDERECO);

  await calcular(result);
  await act(async () => {
    await result.current.calcular();
  });

  expect(result.current.error).toEqual({ tipo: "limite", mensagem });
  expect(result.current.cotacao).toMatchObject(CALCULADO);

  // Outro CEP: a cotação antiga não vale e nada libera a compra
  await act(async () => result.current.setCep("80020000"));
  await act(async () => {
    await result.current.calcular();
  });

  expect(result.current.error.tipo).toBe("limite");
  expect(result.current.cotacao).toBeNull();
  console.error.mockRestore();
});

test("rota indisponível (503): erro genérico e nenhuma cotação", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  quoteShipping.mockRejectedValue({
    response: { status: 503, data: { message: "GOOGLE_ROUTES_API_KEY" } },
  });
  const { result } = montar();

  await calcular(result);

  expect(result.current.cotacao).toBeNull();
  expect(result.current.error.tipo).toBe("indisponivel");
  expect(result.current.error.mensagem).not.toContain("GOOGLE");
  console.error.mockRestore();
});
