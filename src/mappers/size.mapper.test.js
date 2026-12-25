import { toSizePayload } from "./size.mapper";

describe("toSizePayload", () => {
  test("somente os campos do CreateSizeDto, com texto aparado e ordem numérica", () => {
    expect(
      toSizePayload({
        id: 3,
        nome: " 3XL ",
        slug: " 3xl ",
        codigoFornecedor: " XXXL ",
        ordem: "6",
        ativo: false,
        createdAt: "2026-12-25T00:00:00.000Z",
        updatedAt: "2026-12-25T00:00:00.000Z",
      })
    ).toEqual({
      nome: "3XL",
      slug: "3xl",
      codigoFornecedor: "XXXL",
      ordem: 6,
      ativo: false,
    });
  });

  test("código do fornecedor ausente vira null e ativo padrão é true", () => {
    expect(
      toSizePayload({ nome: "P", slug: "p", codigoFornecedor: null, ordem: 1 })
    ).toEqual({
      nome: "P",
      slug: "p",
      codigoFornecedor: null,
      ordem: 1,
      ativo: true,
    });
  });

  test.each(["", "   ", undefined])(
    "código do fornecedor %p vira null (cadastro sem código ou limpar na edição)",
    (codigoFornecedor) => {
      expect(
        toSizePayload({ nome: "G", slug: "g", codigoFornecedor, ordem: 3 })
          .codigoFornecedor
      ).toBeNull();
    }
  );
});
