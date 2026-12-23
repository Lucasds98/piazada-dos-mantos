import { isMaintenanceMode } from "./maintenance";

describe("isMaintenanceMode", () => {
  test("build de produção: ligado por padrão", () => {
    expect(isMaintenanceMode({ NODE_ENV: "production" })).toBe(true);
    expect(
      isMaintenanceMode({
        NODE_ENV: "production",
        REACT_APP_LOJA_EM_MANUTENCAO: "true",
      })
    ).toBe(true);
    // Qualquer valor diferente de "false" mantém a loja protegida
    expect(
      isMaintenanceMode({
        NODE_ENV: "production",
        REACT_APP_LOJA_EM_MANUTENCAO: "nao",
      })
    ).toBe(true);
  });

  test("build de produção: desliga somente com false", () => {
    expect(
      isMaintenanceMode({
        NODE_ENV: "production",
        REACT_APP_LOJA_EM_MANUTENCAO: "false",
      })
    ).toBe(false);
  });

  test("desenvolvimento e testes: desligado, a menos que true", () => {
    expect(isMaintenanceMode({ NODE_ENV: "development" })).toBe(false);
    expect(isMaintenanceMode({ NODE_ENV: "test" })).toBe(false);
    expect(
      isMaintenanceMode({
        NODE_ENV: "development",
        REACT_APP_LOJA_EM_MANUTENCAO: "true",
      })
    ).toBe(true);
  });
});
