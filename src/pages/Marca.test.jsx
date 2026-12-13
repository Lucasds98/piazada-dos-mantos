import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";

import Marca from "./Marca";

import { getProducts } from "../api/products";
import { getBrands } from "../api/brands";

import { brands, buildProduct } from "../testUtils/catalogFixtures";

jest.mock("../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../api/brands", () => ({ getBrands: jest.fn() }));
jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

const umbro = { id: 4, nome: "Umbro", slug: "umbro" };
const penalty = { id: 7, nome: "Penalty", slug: "penalty" };

const retro = { id: 2, nome: "Camisas Retrô", slug: "camisas-retro" };

const products = [
  buildProduct({
    id: 91,
    nome: "Athletico Home 2026",
    brand: umbro,
    preco: "159.99",
  }),
  buildProduct({
    id: 92,
    nome: "Athletico Retrô 2001",
    brand: umbro,
    category: retro,
  }),
  buildProduct({ id: 93, nome: "Camisa Penalty", brand: penalty }),
  buildProduct({
    id: 94,
    nome: "Umbro Inativa",
    brand: umbro,
    ativo: false,
  }),
];

function ProdutoAberto() {
  const { id } = useParams();

  return <p>Produto aberto: {id}</p>;
}

function renderMarca(path) {
  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/marca/:slug" element={<Marca />} />
        <Route path="/produto/:id" element={<ProdutoAberto />} />
      </Routes>
    </MemoryRouter>
  );

  return container;
}

beforeEach(() => {
  jest.clearAllMocks();

  getProducts.mockResolvedValue(products);
  getBrands.mockResolvedValue(brands);
});

test("lista os produtos ativos da marca com logo, preço e navegação", async () => {
  const container = renderMarca("/marca/umbro");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Umbro" })
  ).toBeInTheDocument();
  expect(container.querySelector("img.marca-logo")).toHaveAttribute(
    "src",
    "https://cdn.exemplo.test/brands/umbro.png"
  );

  // Todas as categorias da marca entram; outras marcas e inativos não
  expect(screen.getByText("Athletico Home 2026")).toBeInTheDocument();
  expect(screen.getByText("Athletico Retrô 2001")).toBeInTheDocument();
  expect(screen.queryByText("Camisa Penalty")).not.toBeInTheDocument();
  expect(screen.queryByText("Umbro Inativa")).not.toBeInTheDocument();

  const prices = screen
    .getAllByText(/R\$/)
    .map((item) => item.textContent.replace(/\s+/g, " "));

  expect(prices).toEqual(["R$ 159,99"]);

  userEvent.click(screen.getByText("Athletico Retrô 2001"));

  expect(screen.getByText("Produto aberto: 92")).toBeInTheDocument();
});

test("marca sem produtos exibe estado vazio", async () => {
  renderMarca("/marca/nike");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Nike" })
  ).toBeInTheDocument();
  expect(screen.getByText("Nenhuma camisa disponível.")).toBeInTheDocument();
});

test.each(["marca-inexistente", "marca-inativa"])(
  "marca %s exibe marca não encontrada",
  async (slug) => {
    renderMarca(`/marca/${slug}`);

    expect(
      await screen.findByText("Marca não encontrada.")
    ).toBeInTheDocument();
  }
);

test("erro na API permite tentar novamente", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  renderMarca("/marca/umbro");

  userEvent.click(
    await screen.findByRole("button", { name: "Tentar novamente" })
  );

  expect(await screen.findByText("Athletico Home 2026")).toBeInTheDocument();

  console.error.mockRestore();
});
