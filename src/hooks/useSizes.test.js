import { renderHook, waitFor } from "@testing-library/react";

import useSizes from "./useSizes";
import { getSizes } from "../api/sizes";

jest.mock("../api/sizes", () => ({ getSizes: jest.fn() }));

test("somente ativos: grade adulto e depois infantil, cada uma na sua ordem", async () => {
  getSizes.mockResolvedValue([
    { id: 9, nome: "16", grade: "INFANTIL", ordem: 1, ativo: true },
    { id: 3, nome: "G", grade: "ADULTO", ordem: 3, ativo: true },
    { id: 1, nome: "P", grade: "ADULTO", ordem: 1, ativo: true },
    { id: 2, nome: "M", grade: "ADULTO", ordem: 2, ativo: false },
  ]);

  const { result } = renderHook(() => useSizes());

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.sizes.map((s) => s.nome)).toEqual(["P", "G", "16"]);
});
