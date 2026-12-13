import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";

import Categoria from "./Categoria";

import { getProducts } from "../api/products";
import { getCategories } from "../api/categories";

import { buildProduct } from "../testUtils/catalogFixtures";

jest.mock("../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../api/categories", () => ({ getCategories: jest.fn() }));

const mockToggleFavorite = jest.fn();

jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: mockToggleFavorite,
}));

const camisas = { id: 1, nome: "Camisas", slug: "camisas" };
const retro = { id: 2, nome: "Camisas Retrô", slug: "camisas-retro" };

const categories = [
  { ...camisas, ativo: true, deletedAt: null },
  { ...retro, ativo: true, deletedAt: null },
  {
    id: 3,
    nome: "Jaquetas",
    slug: "jaquetas",
    ativo: true,
    deletedAt: null,
  },
  {
    id: 4,
    nome: "Regatas",
    slug: "regatas",
    ativo: false,
    deletedAt: null,
  },
];

const products = [
  buildProduct({ id: 91, nome: "Camisa Athletico Home 2026" }),
  buildProduct({
    id: 92,
    nome: "Camisa Retrô 2001",
    category: retro,
    preco: "179.99",
  }),
  buildProduct({
    id: 93,
    nome: "Camisa Flamengo Lançamento",
    teamId: 9,
    lancamento: true,
  }),
  buildProduct({
    id: 95,
    nome: "Camisa Retrô Inativa",
    category: retro,
    ativo: false,
  }),
];

function ProdutoAberto() {
  const { id } = useParams();

  return <p>Produto aberto: {id}</p>;
}

function renderCategoria(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/categoria/:slug" element={<Categoria />} />
        <Route path="/produto/:id" element={<ProdutoAberto />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();

  getProducts.mockResolvedValue(products);
  getCategories.mockResolvedValue(categories);
});

test("lista os produtos ativos da categoria real e abre o produto", async () => {
  renderCategoria("/categoria/camisas-retro");

  expect(
    await screen.findByRole("heading", { name: "Camisas Retrô" })
  ).toBeInTheDocument();
  expect(screen.getByText("Camisa Retrô 2001")).toBeInTheDocument();
  expect(screen.queryByText("Camisa Retrô Inativa")).not.toBeInTheDocument();
  expect(
    screen.queryByText("Camisa Athletico Home 2026")
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("img", { name: "Camisa Retrô 2001" })
  ).toHaveAttribute("src", "/images/variants/92/00.jpg");

  expect(screen.getByText(/R\$/).textContent.replace(/\s+/g, " ")).toBe(
    "R$ 179,99"
  );

  userEvent.click(screen.getByText("Camisa Retrô 2001"));

  expect(screen.getByText("Produto aberto: 92")).toBeInTheDocument();
});

test("slug antigo 'retros' abre a categoria Camisas Retrô", async () => {
  renderCategoria("/categoria/retros");

  expect(
    await screen.findByRole("heading", { name: "Camisas Retrô" })
  ).toBeInTheDocument();
  expect(screen.getByText("Camisa Retrô 2001")).toBeInTheDocument();
});

test("lançamentos usa Product.lancamento", async () => {
  renderCategoria("/categoria/lancamentos");

  expect(
    await screen.findByRole("heading", { name: "Lançamentos" })
  ).toBeInTheDocument();
  expect(screen.getByText("Camisa Flamengo Lançamento")).toBeInTheDocument();
  expect(
    screen.queryByText("Camisa Athletico Home 2026")
  ).not.toBeInTheDocument();
  expect(getCategories).not.toHaveBeenCalled();
});

test("brasileirão usa a liga do time do produto", async () => {
  renderCategoria("/categoria/brasileirao");

  expect(
    await screen.findByRole("heading", { name: "Brasileirão" })
  ).toBeInTheDocument();
  expect(screen.getByText("Camisa Athletico Home 2026")).toBeInTheDocument();
  expect(screen.getByText("Camisa Retrô 2001")).toBeInTheDocument();
  expect(screen.getByText("Camisa Flamengo Lançamento")).toBeInTheDocument();
});

test("favoritar usa o id real do produto sem abrir a página", async () => {
  renderCategoria("/categoria/camisas");

  await screen.findByText("Camisa Athletico Home 2026");

  const [primeiro] = screen.getAllByRole("button", {
    name: "Adicionar aos favoritos",
  });

  userEvent.click(primeiro);

  expect(mockToggleFavorite).toHaveBeenCalledWith(91);
  expect(screen.queryByText(/Produto aberto/)).not.toBeInTheDocument();
});

test("categoria sem produtos exibe estado vazio", async () => {
  renderCategoria("/categoria/jaquetas");

  expect(
    await screen.findByText("Nenhuma camisa disponível.")
  ).toBeInTheDocument();
});

test.each(["europeias", "promocoes", "mais-vendidas", "regatas"])(
  "slug sem listagem real (%s) exibe categoria não encontrada",
  async (slug) => {
    renderCategoria(`/categoria/${slug}`);

    expect(
      await screen.findByText("Categoria não encontrada.")
    ).toBeInTheDocument();
  }
);

test("erro na API exibe mensagem e permite tentar novamente", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  renderCategoria("/categoria/camisas");

  expect(
    await screen.findByText("Não foi possível carregar as camisas.")
  ).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

  expect(
    await screen.findByText("Camisa Athletico Home 2026")
  ).toBeInTheDocument();

  console.error.mockRestore();
});
