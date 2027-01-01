import { gradeDoProduto, rotuloTamanho } from "./sizeRules";

test("somente KIT_INFANTIL usa a grade infantil", () => {
  expect(gradeDoProduto("KIT_INFANTIL")).toBe("INFANTIL");

  for (const tipo of ["CLUB", "RETRO", "ACCESSORY", "", null, undefined]) {
    expect(gradeDoProduto(tipo)).toBe("ADULTO");
  }
});

test("rótulo do painel distingue o mesmo nome nas duas grades", () => {
  expect(rotuloTamanho({ nome: "M", grade: "ADULTO" })).toBe("M");
  expect(rotuloTamanho({ nome: "M", grade: "INFANTIL" })).toBe("M (infantil)");
  expect(rotuloTamanho({ nome: "M" })).toBe("M");
  expect(rotuloTamanho(undefined)).toBe("");
});
