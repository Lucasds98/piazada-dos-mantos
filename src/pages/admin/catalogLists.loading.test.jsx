import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Countries from "./Countries";
import Sports from "./Sports";
import Leagues from "./Leagues";
import Brands from "./Brands";
import Categories from "./Categories";
import Products from "./Products";

import * as countriesApi from "../../api/countries";
import * as sportsApi from "../../api/sports";
import * as leaguesApi from "../../api/leagues";
import * as brandsApi from "../../api/brands";
import * as categoriesApi from "../../api/categories";
import * as productsApi from "../../api/products";

import useCountries from "../../hooks/useCountries";
import useSports from "../../hooks/useSports";
import useLeagues from "../../hooks/useLeague";
import useBrands from "../../hooks/useBrands";
import useCategories from "../../hooks/useCategories";
import useProducts from "../../hooks/product/useProducts";

// Hooks reais; só a camada de API é simulada (dados fictícios)
jest.mock("../../api/countries", () => ({
  getCountries: jest.fn(),
  createCountry: jest.fn(),
  updateCountry: jest.fn(),
  deleteCountry: jest.fn(),
}));
jest.mock("../../api/sports", () => ({
  getSports: jest.fn(),
  createSport: jest.fn(),
  updateSport: jest.fn(),
  deleteSport: jest.fn(),
}));
jest.mock("../../api/leagues", () => ({
  getLeagues: jest.fn(),
  createLeague: jest.fn(),
  updateLeague: jest.fn(),
  deleteLeague: jest.fn(),
}));
jest.mock("../../api/brands", () => ({
  getBrands: jest.fn(),
  createBrand: jest.fn(),
  updateBrand: jest.fn(),
  deleteBrand: jest.fn(),
}));
jest.mock("../../api/categories", () => ({
  getCategories: jest.fn(),
  createCategory: jest.fn(),
  updateCategory: jest.fn(),
  deleteCategory: jest.fn(),
}));
jest.mock("../../api/products", () => ({
  getProducts: jest.fn(),
  getProduct: jest.fn(),
  createProduct: jest.fn(),
  updateProduct: jest.fn(),
  deleteProduct: jest.fn(),
}));

const casos = [
  ["Países", Countries, countriesApi, "getCountries", "países", "os países"],
  ["Esportes", Sports, sportsApi, "getSports", "esportes", "os esportes"],
  ["Ligas", Leagues, leaguesApi, "getLeagues", "ligas", "as ligas"],
  ["Marcas", Brands, brandsApi, "getBrands", "marcas", "as marcas"],
  [
    "Categorias",
    Categories,
    categoriesApi,
    "getCategories",
    "categorias",
    "as categorias",
  ],
  ["Produtos", Products, productsApi, "getProducts", "produtos", "os produtos"],
];

const REGISTROS = [
  { id: 1, nome: "Registro Fictício A", ativo: true },
  { id: 2, nome: "Registro Fictício B", ativo: true },
];

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const montar = (Pagina) =>
  render(
    <MemoryRouter>
      <Pagina />
    </MemoryRouter>
  );

beforeEach(() => {
  jest.clearAllMocks();
  // Listas auxiliares (selects dos modais) respondem vazio por padrão
  for (const [, , api, get] of casos) api[get].mockResolvedValue([]);
});

describe.each(casos)(
  "%s — skeleton, vazio e erro",
  (_nome, Pagina, api, get, rotulo, artigo) => {
    test("1ª pintura: skeleton (não mostra 'lista vazia' antes da resposta) e some depois", async () => {
      const resposta = adiado();
      api[get].mockReturnValueOnce(resposta.promise);

      montar(Pagina);

      expect(screen.getByRole("status")).toHaveTextContent(
        `Carregando ${rotulo}...`
      );
      expect(screen.getAllByTestId("entity-skeleton-row").length).toBe(8);
      expect(
        screen.queryByText("Nenhum registro encontrado.")
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();

      await act(async () => {
        resposta.resolve(REGISTROS);
      });

      expect(screen.getByText("Registro Fictício A")).toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    test("lista vazia: mensagem, sem skeleton", async () => {
      api[get].mockResolvedValue([]);
      montar(Pagina);

      expect(
        await screen.findByText("Nenhum registro encontrado.")
      ).toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    test("erro: mensagem própria (não é lista vazia) e 'Tentar novamente' recarrega", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      api[get].mockRejectedValueOnce(new Error("falha de rede"));

      montar(Pagina);

      expect(
        await screen.findByText(`Não foi possível carregar ${artigo}.`)
      ).toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(
        screen.queryByText("Nenhum registro encontrado.")
      ).not.toBeInTheDocument();

      api[get].mockResolvedValue(REGISTROS);
      userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

      expect(
        await screen.findByText("Registro Fictício A")
      ).toBeInTheDocument();
      console.error.mockRestore();
    });
  }
);

describe("Recarga após excluir (mesmos dados): tabela esmaecida, sem skeleton", () => {
  test("Países: as linhas continuam na tela enquanto a lista recarrega", async () => {
    countriesApi.getCountries.mockResolvedValueOnce(REGISTROS);
    countriesApi.deleteCountry.mockResolvedValue({});

    const { container } = montar(Countries);
    await screen.findByText("Registro Fictício A");

    const recarga = adiado();
    countriesApi.getCountries.mockReturnValueOnce(recarga.promise);

    userEvent.click(screen.getAllByTitle("Excluir")[0]);
    userEvent.click(
      within(document.querySelector(".mantos-modal")).getByRole("button", {
        name: "Excluir",
      })
    );

    await waitFor(() =>
      expect(container.querySelector(".entity-table-wrapper")).toHaveAttribute(
        "aria-busy",
        "true"
      )
    );
    expect(screen.getByText("Registro Fictício B")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await act(async () => {
      recarga.resolve([REGISTROS[1]]);
    });

    expect(screen.queryByText("Registro Fictício A")).not.toBeInTheDocument();
    expect(
      container.querySelector(".entity-table-wrapper")
    ).not.toHaveAttribute("aria-busy");
  });
});

// O render do Testing Library já roda os efeitos; aqui se lê o 1º render
// do hook, que é o que o navegador pinta antes da requisição começar.
describe.each([
  ["useCountries", useCountries],
  ["useSports", useSports],
  ["useLeagues", useLeagues],
  ["useBrands", useBrands],
  ["useCategories", useCategories],
  ["useProducts", useProducts],
])("%s", (_nome, useHook) => {
  test("1º render já está carregando e sem erro (sem flash de 'lista vazia')", async () => {
    const renders = [];

    function Sonda() {
      const { loading, error } = useHook();
      renders.push({ loading, error });
      return null;
    }

    render(<Sonda />);

    expect(renders[0]).toEqual({ loading: true, error: null });
    await waitFor(() => expect(renders.at(-1).loading).toBe(false));
  });
});
