import {
  PRONTA_ENTREGA,
  SOB_ENCOMENDA,
  availableForCart,
  quantityInCart,
  splitQuantity,
} from "./saleMode";

const tamanho = ({
  quantidade = 4,
  reservado = 0,
  aceitaEncomenda = false,
}) => ({
  id: 11,
  aceitaEncomenda,
  estoque: { quantidade, reservado },
});

const linha = (productSizeId, quantidade, modoVenda = PRONTA_ENTREGA) => ({
  id: Math.random(),
  productSizeId,
  quantidade,
  modoVenda,
});

describe("quantityInCart", () => {
  test("soma só as linhas pronta entrega do mesmo tamanho", () => {
    const items = [
      linha(11, 2),
      linha(11, 1),
      linha(11, 5, SOB_ENCOMENDA), // encomenda não consome estoque físico
      linha(12, 3), // outro tamanho
    ];

    expect(quantityInCart(items, 11)).toBe(3);
    expect(quantityInCart(items, 12)).toBe(3);
    expect(quantityInCart(items, 99)).toBe(0);
  });

  test("linhas sob encomenda não são descontadas", () => {
    expect(quantityInCart([linha(11, 4, SOB_ENCOMENDA)], 11)).toBe(0);
  });

  test("aceita id em texto (mesmo tamanho)", () => {
    expect(quantityInCart([linha("11", 2)], 11)).toBe(2);
  });

  test("carrinho vazio, ausente ou sem tamanho resulta em 0", () => {
    expect(quantityInCart([], 11)).toBe(0);
    expect(quantityInCart(undefined, 11)).toBe(0);
    expect(quantityInCart([linha(11, 2)], null)).toBe(0);
  });
});

describe("availableForCart", () => {
  test("desconta reservado e carrinho, sem ficar negativo", () => {
    expect(availableForCart(tamanho({}), 0)).toBe(4);
    expect(availableForCart(tamanho({ reservado: 1 }), 2)).toBe(1);
    expect(availableForCart(tamanho({}), 4)).toBe(0);
    expect(availableForCart(tamanho({}), 6)).toBe(0);
  });
});

describe("splitQuantity com itens no carrinho", () => {
  test("estoque 4, 2 no carrinho, pedido 3, sem encomenda: só 2 pronta entrega", () => {
    expect(splitQuantity(tamanho({}), 3, false, 2)).toEqual({
      prontaEntrega: 2,
      sobEncomenda: 0,
    });
  });

  test("estoque 4, 2 no carrinho, pedido 3, com encomenda: 2 pronta + 1 encomenda", () => {
    expect(
      splitQuantity(tamanho({ aceitaEncomenda: true }), 3, false, 2)
    ).toEqual({ prontaEntrega: 2, sobEncomenda: 1 });
  });

  test("todo o estoque no carrinho, com encomenda: tudo sob encomenda", () => {
    expect(
      splitQuantity(tamanho({ aceitaEncomenda: true }), 2, false, 4)
    ).toEqual({ prontaEntrega: 0, sobEncomenda: 2 });
  });

  test("todo o estoque no carrinho, sem encomenda: nada a vender", () => {
    expect(splitQuantity(tamanho({}), 1, false, 4)).toEqual({
      prontaEntrega: 0,
      sobEncomenda: 0,
    });
  });

  test("personalização continua totalmente sob encomenda", () => {
    expect(
      splitQuantity(tamanho({ aceitaEncomenda: true }), 3, true, 2)
    ).toEqual({ prontaEntrega: 0, sobEncomenda: 3 });
    expect(
      splitQuantity(tamanho({ aceitaEncomenda: true }), 3, true, 0)
    ).toEqual({ prontaEntrega: 0, sobEncomenda: 3 });
    expect(splitQuantity(tamanho({}), 3, true, 0)).toEqual({
      prontaEntrega: 0,
      sobEncomenda: 0,
    });
  });

  test("sem carrinho, o comportamento anterior é mantido", () => {
    expect(splitQuantity(tamanho({}), 3, false)).toEqual({
      prontaEntrega: 3,
      sobEncomenda: 0,
    });
    expect(splitQuantity(tamanho({ aceitaEncomenda: true }), 6, false)).toEqual(
      { prontaEntrega: 4, sobEncomenda: 2 }
    );
  });
});
