import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";

import Time from "./Time";

import { getProducts } from "../api/products";
import { getTeams } from "../api/teams";

import { buildProduct, teams } from "../testUtils/catalogFixtures";

jest.mock("../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../api/teams", () => ({ getTeams: jest.fn() }));
jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

function ProdutoAberto() {
  const { id } = useParams();

  return <p>Produto aberto: {id}</p>;
}

function renderTime(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/futebol/:pais/:liga/:time" element={<Time />} />
        <Route path="/produto/:id" element={<ProdutoAberto />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();

  getTeams.mockResolvedValue(teams);
});

test("lista as camisas ativas do time e abre a página do produto", async () => {
  getProducts.mockResolvedValue([
    buildProduct({
      id: 91,
      nome: "Camisa Athletico Home 2026",
      preco: "159.99",
    }),
    buildProduct({ id: 95, nome: "Camisa Inativa", ativo: false }),
  ]);

  renderTime("/futebol/brasil/brasileirao-serie-a/athletico-paranaense");

  expect(
    await screen.findByRole("heading", { name: "Athletico Paranaense" })
  ).toBeInTheDocument();
  expect(getProducts).toHaveBeenCalledWith({ teamId: 1 });
  expect(screen.queryByText("Camisa Inativa")).not.toBeInTheDocument();
  expect(screen.getByText(/R\$/).textContent.replace(/\s+/g, " ")).toBe(
    "R$ 159,99"
  );

  userEvent.click(screen.getByText("Camisa Athletico Home 2026"));

  expect(screen.getByText("Produto aberto: 91")).toBeInTheDocument();
});

test("time sem camisas exibe estado vazio", async () => {
  getProducts.mockResolvedValue([]);

  renderTime("/futebol/brasil/brasileirao-serie-a/flamengo");

  expect(
    await screen.findByText("Nenhuma camisa disponível.")
  ).toBeInTheDocument();
});

test("slug inexistente exibe time não encontrado", async () => {
  renderTime("/futebol/brasil/brasileirao-serie-a/time-inexistente");

  expect(await screen.findByText("Time não encontrado.")).toBeInTheDocument();
  expect(getProducts).not.toHaveBeenCalled();
});
