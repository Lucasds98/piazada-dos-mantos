import toProductCard, { isAvailable } from "./productCard";

// Produto no formato de GET /products: o Prisma serializa
// ProductVariant.preco (Decimal) como texto
function product(variants) {
  return { id: 1, nome: "Camisa Teste", images: [], variants };
}

test("produto com preço usa o preço base da versão", () => {
  const card = toProductCard(
    product([{ id: 10, preco: "159.99", images: [{ url: "/capa.jpg" }] }])
  );

  expect(card.preco).toBe(159.99);
  expect(card.precoAPartirDe).toBe(false);
  expect(card.imagens).toEqual(["/capa.jpg"]);
});

test("versões com o mesmo preço não mostram 'a partir de'", () => {
  const card = toProductCard(
    product([
      { id: 10, preco: "149.99", images: [] },
      { id: 11, preco: "149.99", images: [] },
    ])
  );

  expect(card.preco).toBe(149.99);
  expect(card.precoAPartirDe).toBe(false);
});

test("versões com preços diferentes mostram o menor como 'a partir de'", () => {
  const card = toProductCard(
    product([
      { id: 10, preco: "189.99", images: [{ url: "/capa.jpg" }] },
      { id: 11, preco: "159.99", images: [] },
    ])
  );

  expect(card.preco).toBe(159.99);
  expect(card.precoAPartirDe).toBe(true);
  // A capa continua sendo a da primeira versão
  expect(card.imagens).toEqual(["/capa.jpg"]);
});

test("versões sem preço são ignoradas no cálculo", () => {
  const card = toProductCard(
    product([
      { id: 10, preco: null, images: [] },
      { id: 11, preco: "139.99", images: [] },
    ])
  );

  expect(card.preco).toBe(139.99);
  expect(card.precoAPartirDe).toBe(false);
});

test.each([
  ["sem versões", []],
  ["versões sem preço", [{ id: 10, preco: null, images: [] }]],
  ["sem o campo variants", undefined],
])("produto %s fica sem preço", (_, variants) => {
  const card = toProductCard(product(variants));

  expect(card.preco).toBeNull();
  expect(card.precoAPartirDe).toBe(false);
});

test.each([
  [{ ativo: true, deletedAt: null }, true],
  [{ deletedAt: null }, true],
  [{ ativo: false, deletedAt: null }, false],
  [{ ativo: true, deletedAt: "2026-10-01T00:00:00.000Z" }, false],
  [null, false],
  [undefined, false],
])("isAvailable(%o) é %s", (item, expected) => {
  expect(isAvailable(item)).toBe(expected);
});

describe("imagem do card", () => {
  const R2 =
    "https://img.exemplo.com/variantes/10/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp";

  it("imagem da versão no R2: URL absoluta preservada, sem miniatura", () => {
    const card = toProductCard(
      product([{ id: 10, preco: "99.90", images: [{ url: R2 }] }])
    );

    expect(card.imagens).toEqual([R2]);
    expect(card.thumbnail).toBeNull();
  });

  it("sem imagem da versão: usa as imagens antigas do produto (/images)", () => {
    const card = toProductCard({
      ...product([{ id: 10, preco: "99.90", images: [] }]),
      folder: "23-24-01",
      team: {
        slug: "time",
        league: { slug: "liga", country: { slug: "pais" } },
      },
      images: [{ fileName: "00.jpg" }],
    });

    expect(card.imagens).toEqual(["/images/pais/liga/time/23-24-01/00.jpg"]);
    expect(card.thumbnail).toBe(
      "/images/pais/liga/time/23-24-01/thumbs/00.webp"
    );
  });

  it("sem nenhuma imagem: lista vazia (o ProductCard usa o placeholder)", () => {
    const card = toProductCard(
      product([{ id: 10, preco: "99.90", images: [] }])
    );

    expect(card.imagens).toEqual([]);
    expect(card.thumbnail).toBeNull();
  });
});
