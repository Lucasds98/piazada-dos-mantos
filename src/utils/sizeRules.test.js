import { ORDEM_MAXIMA_NORMAL, isSpecialSize } from "./sizeRules";

describe("isSpecialSize (espelho de ordem > 5 do backend)", () => {
  test("limite é 5", () => {
    expect(ORDEM_MAXIMA_NORMAL).toBe(5);
  });

  test.each([
    ["P", 1, false],
    ["M", 2, false],
    ["G", 3, false],
    ["GG", 4, false],
    ["2XL", 5, false],
    ["3XL", 6, true],
    ["4XL", 7, true],
  ])("%s (ordem %i) → especial = %s", (_nome, ordem, esperado) => {
    expect(isSpecialSize({ ordem })).toBe(esperado);
  });

  test("ordem em texto, ausente ou inválida", () => {
    expect(isSpecialSize({ ordem: "6" })).toBe(true);
    expect(isSpecialSize({ ordem: "5" })).toBe(false);
    expect(isSpecialSize({})).toBe(false);
    expect(isSpecialSize(null)).toBe(false);
    expect(isSpecialSize({ ordem: "abc" })).toBe(false);
  });
});
