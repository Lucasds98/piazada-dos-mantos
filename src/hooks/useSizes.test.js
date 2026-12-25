import { renderHook, waitFor } from "@testing-library/react";

import useSizes from "./useSizes";
import { getSizes } from "../api/sizes";

jest.mock("../api/sizes", () => ({
  getSizes: jest.fn(),
  createSize: jest.fn(),
  updateSize: jest.fn(),
  deleteSize: jest.fn(),
}));

const TAMANHOS = [
  { id: 3, nome: "G", ordem: 3, ativo: true },
  { id: 1, nome: "P", ordem: 1, ativo: true },
  { id: 2, nome: "M", ordem: 2, ativo: false },
];

beforeEach(() => {
  getSizes.mockResolvedValue(TAMANHOS.map((s) => ({ ...s })));
});

test("padrão (cadastro de produtos): somente ativos, na ordem", async () => {
  const { result } = renderHook(() => useSizes());

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.sizes.map((s) => s.nome)).toEqual(["P", "G"]);
});

test("incluirInativos (admin de tamanhos): todos, na ordem", async () => {
  const { result } = renderHook(() => useSizes({ incluirInativos: true }));

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.sizes.map((s) => s.nome)).toEqual(["P", "M", "G"]);
});
