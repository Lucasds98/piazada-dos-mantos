import { toSizeGradePayload, toSizeRow } from "./size.mapper";

const size = (id, campos = {}) => ({
  id,
  nome: `T${id}`,
  codigoFornecedor: null,
  ativo: true,
  especial: false,
  adicional: null,
  versoesVinculadas: 0,
  ...campos,
});

const GRADE = {
  versao: "v1",
  tamanhos: [
    size(1),
    size(2, { especial: true }),
    size(3, { especial: true, adicional: 7.5, codigoFornecedor: "XG" }),
  ],
};

test("sem edição, o payload repete o que veio do backend", () => {
  const payload = toSizeGradePayload(GRADE.tamanhos.map(toSizeRow), GRADE);

  expect(payload).toEqual({
    versao: "v1",
    tamanhos: GRADE.tamanhos.map(({ versoesVinculadas, ...campos }) => campos),
    removidos: [],
  });
});

test("ordem da lista, tamanho novo sem id, remoção explícita e textos aparados", () => {
  const [um, , tres] = GRADE.tamanhos.map(toSizeRow);

  const payload = toSizeGradePayload(
    [
      { ...tres, valorAdicional: " 12,90 " },
      { ...um, nome: "  4   anos " },
      { ...um, id: undefined, nome: "Novo", codigoFornecedor: " " },
    ],
    GRADE
  );

  expect(payload.tamanhos.map((t) => [t.id, t.nome, t.adicional])).toEqual([
    [3, "T3", 12.9],
    [1, "4 anos", null],
    [undefined, "Novo", null],
  ]);
  expect(payload.tamanhos[2].codigoFornecedor).toBeNull();
  expect(payload.removidos).toEqual([2]);
});

test("deixar de usar o valor próprio descarta o valor digitado", () => {
  const row = { ...toSizeRow(GRADE.tamanhos[2]), tipoAdicional: "PADRAO" };

  expect(toSizeGradePayload([row], GRADE).tamanhos[0]).toMatchObject({
    especial: true,
    adicional: null,
  });
});
