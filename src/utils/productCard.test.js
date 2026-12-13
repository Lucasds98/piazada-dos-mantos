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
