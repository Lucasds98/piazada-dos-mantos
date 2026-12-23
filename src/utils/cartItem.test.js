import {
  getCartItemImage,
  getCartItemLimit,
  getCartItemNotice,
  getCartItemWarning,
} from "./cartItem";

// Linha do carrinho como o backend devolve (CartMapper)
const linha = (overrides = {}) => ({
  id: 1,
  productSizeId: 30,
  modoVenda: "PRONTA_ENTREGA",
  quantidade: 1,
  estoqueDisponivel: 3,
  aceitaEncomenda: false,
  indisponivel: false,
  ...overrides,
});

describe("getCartItemLimit", () => {
  it("uma linha: limite = estoque disponível (ou o máximo, se menor)", () => {
    expect(getCartItemLimit(linha(), 99, [linha()])).toBe(3);
    expect(getCartItemLimit(linha(), 2, [linha()])).toBe(2);
  });

  it("várias linhas do mesmo tamanho (com e sem patch): desconta as outras", () => {
    const semPatch = linha({ id: 1, quantidade: 2 });
    const comPatch = linha({ id: 2, quantidade: 1, patchId: 5 });
    const items = [semPatch, comPatch];

    // 3 em estoque: a linha sem patch pode ir até 2, a com patch até 1
    expect(getCartItemLimit(semPatch, 99, items)).toBe(2);
    expect(getCartItemLimit(comPatch, 99, items)).toBe(1);
  });

  it("estoque todo nas outras linhas: limite 0 (nunca negativo)", () => {
    const a = linha({ id: 1, quantidade: 3 });
    const b = linha({ id: 2, quantidade: 1, patchId: 5 });

    expect(getCartItemLimit(b, 99, [a, b])).toBe(0);
  });

  it("não desconta outros tamanhos nem linhas sob encomenda", () => {
    const item = linha({ id: 1, quantidade: 1 });
    const outroTamanho = linha({ id: 2, productSizeId: 31, quantidade: 3 });
    const encomenda = linha({
      id: 3,
      quantidade: 3,
      modoVenda: "SOB_ENCOMENDA",
      estoqueDisponivel: null,
    });

    expect(getCartItemLimit(item, 99, [item, outroTamanho, encomenda])).toBe(3);
  });

  it("aceita encomenda ou linha sob encomenda: só o máximo por item", () => {
    expect(getCartItemLimit(linha({ aceitaEncomenda: true }), 99, [])).toBe(99);
    expect(
      getCartItemLimit(linha({ estoqueDisponivel: null }), 99, [linha()])
    ).toBe(99);
  });

  it("sem a lista do carrinho: comportamento anterior (só a própria linha)", () => {
    expect(getCartItemLimit(linha(), 99)).toBe(3);
  });
});

describe("getCartItemWarning / getCartItemNotice", () => {
  it("linhas do mesmo tamanho que, somadas, passam do estoque: aviso bloqueante em todas", () => {
    const a = linha({ id: 1, quantidade: 2 });
    const b = linha({ id: 2, quantidade: 2, patchId: 5 });
    const items = [a, b];

    for (const item of items) {
      expect(getCartItemWarning(item, items)).toBe(
        "Restam apenas 3 em estoque deste tamanho, somando as outras linhas do carrinho. Ajuste a quantidade."
      );
    }
  });

  it("somadas dentro do estoque: sem aviso", () => {
    const a = linha({ id: 1, quantidade: 2 });
    const b = linha({ id: 2, quantidade: 1, patchId: 5 });

    expect(getCartItemWarning(a, [a, b])).toBe("");
    expect(getCartItemWarning(b, [a, b])).toBe("");
  });

  it("uma linha só acima do estoque: mensagem de sempre", () => {
    const item = linha({ quantidade: 4 });

    expect(getCartItemWarning(item, [item])).toBe(
      "Restam apenas 3 em estoque. Ajuste a quantidade."
    );
  });

  it("aceita encomenda: não bloqueia; aviso informativo considera as outras linhas", () => {
    const a = linha({ id: 1, quantidade: 2, aceitaEncomenda: true });
    const b = linha({ id: 2, quantidade: 2, aceitaEncomenda: true });

    expect(getCartItemWarning(a, [a, b])).toBe("");
    expect(getCartItemNotice(a, [a, b])).toBe(
      "Restam 3 em pronta entrega deste tamanho, somando as outras linhas do carrinho. O restante poderá seguir sob encomenda — você confirma na finalização."
    );
  });

  it("esgotado continua com a mensagem de remover", () => {
    const item = linha({ estoqueDisponivel: 0 });

    expect(getCartItemWarning(item, [item])).toBe(
      "Este tamanho esgotou. Remova o item para continuar."
    );
  });
});

describe("getCartItemImage", () => {
  const R2 =
    "https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg";

  it("imagem principal da versão no R2: URL absoluta preservada", () => {
    const item = {
      variant: {
        images: [
          {
            url: "https://img.exemplo.com/variantes/7/imagens/outra.jpg",
            principal: false,
          },
          { url: R2, principal: true },
        ],
      },
    };

    expect(getCartItemImage(item)).toEqual({ src: R2, fallback: null });
  });

  it("imagem antiga da versão (/images) continua funcionando", () => {
    const antiga = "/images/pais/liga/time/pasta/variants/7/00.jpg";

    expect(
      getCartItemImage({ variant: { images: [{ url: antiga }] } })
    ).toEqual({ src: antiga, fallback: null });
  });

  it("sem imagem da versão: miniatura antiga do produto com a original de reserva", () => {
    const item = {
      variant: { images: [] },
      product: {
        folder: "pasta",
        team: {
          slug: "time",
          league: { slug: "liga", country: { slug: "pais" } },
        },
        images: [{ fileName: "00.jpg" }],
      },
    };

    expect(getCartItemImage(item)).toEqual({
      src: "/images/pais/liga/time/pasta/thumbs/00.webp",
      fallback: "/images/pais/liga/time/pasta/00.jpg",
    });
  });

  it("sem nenhuma imagem: nada a exibir", () => {
    expect(getCartItemImage({ variant: { images: [] }, product: {} })).toEqual({
      src: null,
      fallback: null,
    });
  });
});
