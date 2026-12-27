import { act, renderHook } from "@testing-library/react";

import useCreateOrder from "./useCreateOrder";
import { createOrder } from "../api/orders";

jest.mock("../api/orders", () => ({ createOrder: jest.fn() }));

const DADOS = {
  enderecoId: 130,
  metodoPagamento: "PIX",
  totalEsperado: 249.8,
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function httpError(status, data) {
  const error = new Error(`HTTP ${status}`);
  error.response = { status, data };
  return error;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe("useCreateOrder — um pedido por vez", () => {
  it("cliques repetidos durante o envio: só uma requisição", async () => {
    const pendente = deferred();
    createOrder.mockReturnValue(pendente.promise);

    const { result } = renderHook(() => useCreateOrder());

    let primeiro;
    let segundo;
    let terceiro;

    await act(async () => {
      primeiro = result.current.submit(DADOS);
      segundo = result.current.submit(DADOS);
      terceiro = result.current.submit(DADOS);
    });

    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(createOrder).toHaveBeenCalledWith(DADOS);
    expect(result.current.submitting).toBe(true);
    await expect(segundo).resolves.toBeNull();
    await expect(terceiro).resolves.toBeNull();

    await act(async () => {
      pendente.resolve({ id: 1, codigo: "PZ-1" });
    });

    await expect(primeiro).resolves.toEqual({
      order: { id: 1, codigo: "PZ-1" },
    });
  });

  it("depois de criado, não cria outro pedido", async () => {
    createOrder.mockResolvedValue({ id: 1 });

    const { result } = renderHook(() => useCreateOrder());

    await act(async () => {
      await result.current.submit(DADOS);
    });

    let novo;
    await act(async () => {
      novo = await result.current.submit(DADOS);
    });

    expect(novo).toBeNull();
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it("erro: libera nova tentativa (o carrinho continua no backend)", async () => {
    createOrder
      .mockRejectedValueOnce(
        httpError(409, { message: "Seu carrinho foi alterado." })
      )
      .mockResolvedValueOnce({ id: 2 });

    const { result } = renderHook(() => useCreateOrder());

    let falha;
    await act(async () => {
      falha = await result.current.submit(DADOS);
    });

    expect(falha.error).toMatchObject({ status: 409 });
    expect(result.current.submitting).toBe(false);
    expect(result.current.error).toMatchObject({ status: 409 });

    let sucesso;
    await act(async () => {
      sucesso = await result.current.submit(DADOS);
    });

    expect(sucesso).toEqual({ order: { id: 2 } });
    expect(createOrder).toHaveBeenCalledTimes(2);
  });
});

describe("useCreateOrder — erros", () => {
  async function erroDe(error) {
    createOrder.mockRejectedValue(error);
    const { result } = renderHook(() => useCreateOrder());

    let retorno;
    await act(async () => {
      retorno = await result.current.submit(DADOS);
    });

    return retorno.error;
  }

  it("sem resposta (rede/timeout): status null e aviso de conferir o carrinho", async () => {
    const error = await erroDe(new Error("timeout of 60000ms exceeded"));

    expect(error.status).toBeNull();
    expect(error.mensagem).toMatch(/Conferimos seu carrinho/);
  });

  it("500: mensagem genérica (sem detalhe interno)", async () => {
    const error = await erroDe(
      httpError(500, { message: "PrismaClientKnownRequestError: ..." })
    );

    expect(error.mensagem).toBe(
      "Não foi possível finalizar o pedido agora. Tente novamente em instantes."
    );
  });

  it("409 TOTAL_ALTERADO: devolve os novos valores do backend", async () => {
    const error = await erroDe(
      httpError(409, {
        code: "TOTAL_ALTERADO",
        message: "O total do pedido mudou.",
        subtotal: 200,
        frete: 15,
        total: 215,
      })
    );

    expect(error).toMatchObject({
      code: "TOTAL_ALTERADO",
      valores: { subtotal: 200, frete: 15, total: 215 },
    });
  });

  it("409 MODO_ALTERADO: devolve os itens que passam a sob encomenda", async () => {
    const itens = [{ itemId: 7, quantidadeEncomenda: 1 }];
    const error = await erroDe(
      httpError(409, {
        code: "MODO_ALTERADO",
        message: "O estoque acabou.",
        itens,
      })
    );

    expect(error).toMatchObject({ code: "MODO_ALTERADO", itens });
  });

  it("400 carrinho vazio: mensagem do backend", async () => {
    const error = await erroDe(
      httpError(400, { message: "Seu carrinho está vazio." })
    );

    expect(error).toMatchObject({
      status: 400,
      mensagem: "Seu carrinho está vazio.",
    });
  });

  it("429 cota diária do frete: mensagem do backend e nenhum pedido", async () => {
    const message =
      "Não conseguimos calcular o frete para finalizar agora, e nenhum pedido foi criado.";
    createOrder.mockRejectedValue(
      httpError(429, { statusCode: 429, code: "COTA_DIARIA_FRETE", message })
    );
    const { result } = renderHook(() => useCreateOrder());

    let retorno;
    await act(async () => {
      retorno = await result.current.submit(DADOS);
    });

    expect(retorno.order).toBeUndefined();
    expect(retorno.error).toEqual({ status: 429, mensagem: message });
    expect(result.current.submitting).toBe(false);
  });

  it("409 LIMITE_PEDIDOS_ABERTOS: mensagem do backend com o código", async () => {
    const error = await erroDe(
      httpError(409, {
        code: "LIMITE_PEDIDOS_ABERTOS",
        message: "Você já tem 3 pedidos aguardando pagamento.",
        limite: 3,
      })
    );

    expect(error).toEqual({
      status: 409,
      code: "LIMITE_PEDIDOS_ABERTOS",
      mensagem: "Você já tem 3 pedidos aguardando pagamento.",
    });
  });
});
