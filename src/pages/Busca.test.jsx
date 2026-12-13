import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";

import Busca from "./Busca";

import { getProducts } from "../api/products";

import { buildProduct } from "../testUtils/catalogFixtures";

jest.mock("../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

function ProdutoAberto() {
  const { id } = useParams();

  return <p>Produto aberto: {id}</p>;
}

function renderBusca(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/buscar" element={<Busca />} />
        <Route path="/produto/:id" element={<ProdutoAberto />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();

  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Athletico Paranaense Home 2026" }),
    buildProduct({ id: 92, nome: "Camisa Athletico Paranaense Away 2026" }),
    buildProduct({
      id: 98,
      nome: "Camisa Athletico Paranaense Home 2018",
      category: { id: 2, nome: "Camisas Retrô", slug: "camisas-retro" },
    }),
    buildProduct({
      id: 95,
      nome: "Camisa Athletico Paranaense Inativa 2026",
      ativo: false,
    }),
  ]);
});

test("busca ignora acentos e exige todas as palavras", async () => {
  renderBusca("/buscar?q=athletico%20home%202026");

  expect(
    await screen.findByText("Camisa Athletico Paranaense Home 2026")
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Camisa Athletico Paranaense Away 2026")
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText("Camisa Athletico Paranaense Inativa 2026")
  ).not.toBeInTheDocument();

  userEvent.click(screen.getByText("Camisa Athletico Paranaense Home 2026"));

  expect(screen.getByText("Produto aberto: 91")).toBeInTheDocument();
});

test("busca encontra por liga e categoria", async () => {
  renderBusca("/buscar?q=retro%20brasileirao");

  expect(
    await screen.findByText("Camisa Athletico Paranaense Home 2018")
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Camisa Athletico Paranaense Home 2026")
  ).not.toBeInTheDocument();
});

test("busca sem resultado exibe estado vazio", async () => {
  renderBusca("/buscar?q=barcelona");

  expect(
    await screen.findByText("Nenhuma camisa encontrada.")
  ).toBeInTheDocument();
});

test("busca sem termo orienta o cliente", () => {
  renderBusca("/buscar");

  expect(screen.getByText("O que você está procurando?")).toBeInTheDocument();
  expect(getProducts).not.toHaveBeenCalled();
});
