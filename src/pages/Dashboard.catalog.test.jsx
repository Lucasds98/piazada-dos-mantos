import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Dashboard from "./Dashboard";
import Sidebar from "../components/Layout/Sidebar/Sidebar";

import { getProducts } from "../api/products";
import { getHome } from "../api/home";
import { getCategories } from "../api/categories";
import { getCountries } from "../api/countries";
import { getLeagues } from "../api/leagues";
import { getBrands } from "../api/brands";
import { getSports } from "../api/sports";
import { getTeams } from "../api/teams";
import { STORE_PRODUCTS_TTL } from "../api/storeProducts";
import { resetNavigationCache } from "../hooks/useNavigation";

import {
  brands,
  buildProduct,
  countries,
  leagues,
  sports,
  teams,
} from "../testUtils/catalogFixtures";

jest.mock("../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../api/home", () => ({ getHome: jest.fn() }));
jest.mock("../api/categories", () => ({ getCategories: jest.fn() }));
jest.mock("../api/countries", () => ({ getCountries: jest.fn() }));
jest.mock("../api/leagues", () => ({ getLeagues: jest.fn() }));
jest.mock("../api/brands", () => ({ getBrands: jest.fn() }));
jest.mock("../api/sports", () => ({ getSports: jest.fn() }));
jest.mock("../api/teams", () => ({ getTeams: jest.fn() }));
jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

const umbro = { id: 4, nome: "Umbro", slug: "umbro" };
const retro = { id: 2, nome: "Camisas Retrô", slug: "camisas-retro" };

const categories = [
  { id: 1, nome: "Camisas", slug: "camisas", ativo: true, deletedAt: null },
  { ...retro, ativo: true, deletedAt: null },
];

// Um catálogo que alimenta todas as vitrines: lançamento, retrô, Brasileirão
// (Athletico) e marca (Umbro)
const catalog = [
  buildProduct({
    id: 91,
    nome: "Athletico Home 2026",
    lancamento: true,
    brand: umbro,
    preco: "159.99",
  }),
  buildProduct({
    id: 98,
    nome: "Athletico Home 2001",
    category: retro,
    brand: umbro,
    preco: "179.99",
  }),
];

function renderStore() {
  return render(
    <MemoryRouter>
      <Sidebar collapsed={false} />
      <Dashboard />
    </MemoryRouter>
  );
}

function section(title) {
  return within(
    screen.getByRole("heading", { name: title }).closest("section")
  );
}

// Espera todas as vitrines e o menu terminarem de carregar
async function waitForStore() {
  await waitFor(() => {
    expect(section("Lançamentos").getByText("Athletico Home 2026"));
    expect(section("Camisas Retrô").getByText("Athletico Home 2001"));
    expect(section("Brasileirão").getByText("Athletico Home 2001"));
    expect(
      within(screen.getByRole("region", { name: "Marcas" })).getByRole("link", {
        name: "Umbro",
      })
    );
    expect(screen.getByRole("button", { name: "Futebol" }));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNavigationCache();

  getHome.mockResolvedValue({});
  getCategories.mockResolvedValue(categories);
  getCountries.mockResolvedValue(countries);
  getLeagues.mockResolvedValue(leagues);
  getBrands.mockResolvedValue(brands);
  getSports.mockResolvedValue(sports);
  getTeams.mockResolvedValue(teams);
  getProducts.mockResolvedValue(catalog);
});

test("a Home e o menu fazem um único GET /products e usam o mesmo catálogo", async () => {
  renderStore();

  await waitForStore();

  // Hero, Lançamentos, Retrô, Brasileirão, Marcas e menu: uma requisição
  expect(getProducts).toHaveBeenCalledTimes(1);
  expect(getProducts).toHaveBeenCalledWith();

  // O mesmo catálogo chega ao Hero e ao menu
  expect(
    screen.getByRole("heading", { level: 1, name: "Athletico Home 2026" })
  ).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "Futebol" }));
  userEvent.click(screen.getByRole("button", { name: "Expandir Brasil" }));
  userEvent.click(
    screen.getByRole("button", { name: "Expandir Brasileirão Série A" })
  );

  expect(
    screen.getByRole("link", { name: "Athletico Paranaense" })
  ).toBeInTheDocument();
  expect(getProducts).toHaveBeenCalledTimes(1);
});

test("Tentar novamente faz uma nova requisição", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  renderStore();

  const launches = section("Lançamentos");

  userEvent.click(
    await launches.findByRole("button", { name: "Tentar novamente" })
  );

  expect(
    await section("Lançamentos").findByText("Athletico Home 2026")
  ).toBeInTheDocument();
  expect(getProducts).toHaveBeenCalledTimes(2);

  console.error.mockRestore();
});

test("dentro da validade a Home reaproveita o catálogo; depois consulta de novo", async () => {
  let now = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);

  const first = renderStore();
  await waitForStore();
  first.unmount();

  // Voltar à Home antes de 60s: sem nova requisição
  now += STORE_PRODUCTS_TTL - 1;

  const second = renderStore();
  await waitForStore();
  second.unmount();

  expect(getProducts).toHaveBeenCalledTimes(1);

  // Depois de 60s: nova requisição (Home e menu continuam compartilhando)
  now += STORE_PRODUCTS_TTL;

  renderStore();
  await waitForStore();

  expect(getProducts).toHaveBeenCalledTimes(2);

  Date.now.mockRestore();
});

describe("sincronização após Tentar novamente", () => {
  test("erro no catálogo: um retry em uma seção recarrega todas com uma única requisição", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    getProducts.mockRejectedValueOnce(new Error("Network Error"));

    renderStore();

    // Todas as partes que dependem do catálogo falham juntas
    const launches = section("Lançamentos");
    await launches.findByRole("button", { name: "Tentar novamente" });

    expect(
      await screen.findByText("Não foi possível carregar a vitrine.")
    ).toBeInTheDocument();
    expect(
      await section("Camisas Retrô").findByText(
        "Não foi possível carregar as camisas."
      )
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Não foi possível carregar as marcas.")
    ).toBeInTheDocument();
    expect(getProducts).toHaveBeenCalledTimes(1);

    userEvent.click(launches.getByRole("button", { name: "Tentar novamente" }));

    // Hero, vitrines, marcas e menu se recuperam com o mesmo catálogo
    await waitForStore();

    expect(
      screen.getByRole("heading", { level: 1, name: "Athletico Home 2026" })
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Não foi possível carregar as camisas.")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Não foi possível carregar a vitrine.")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Não foi possível carregar as marcas.")
    ).not.toBeInTheDocument();

    // Somente uma nova requisição ao /products
    expect(getProducts).toHaveBeenCalledTimes(2);

    console.error.mockRestore();
  });

  test("retry em uma seção leva o catálogo atualizado a todas as vitrines e ao menu", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});

    // Primeira carga: só o Retrô falha (GET /categories)
    getCategories.mockRejectedValueOnce(new Error("Network Error"));

    renderStore();

    const retroSection = section("Camisas Retrô");

    await retroSection.findByRole("button", { name: "Tentar novamente" });
    expect(
      await section("Lançamentos").findByText("Athletico Home 2026")
    ).toBeInTheDocument();

    // O catálogo mudou: novo lançamento do Flamengo (Umbro, Brasileirão)
    const updated = [
      ...catalog,
      buildProduct({
        id: 150,
        nome: "Flamengo Home 2026",
        teamId: 9,
        lancamento: true,
        brand: umbro,
        preco: "199.99",
        createdAt: "2026-11-01T00:00:00.000Z",
      }),
    ];
    getProducts.mockResolvedValue(updated);

    userEvent.click(
      retroSection.getByRole("button", { name: "Tentar novamente" })
    );

    expect(
      await section("Camisas Retrô").findByText("Athletico Home 2001")
    ).toBeInTheDocument();

    // As vitrines que já estavam carregadas recebem o produto novo
    expect(
      await section("Lançamentos").findByText("Flamengo Home 2026")
    ).toBeInTheDocument();
    expect(
      await section("Brasileirão").findByText("Flamengo Home 2026")
    ).toBeInTheDocument();

    // Hero: o lançamento mais recente passa a ser o primeiro slide
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Flamengo Home 2026",
      })
    ).toBeInTheDocument();

    // Menu: o Flamengo aparece junto do Athletico (mesmo catálogo)
    userEvent.click(screen.getByRole("button", { name: "Futebol" }));
    userEvent.click(screen.getByRole("button", { name: "Expandir Brasil" }));
    userEvent.click(
      screen.getByRole("button", { name: "Expandir Brasileirão Série A" })
    );

    expect(
      await screen.findByRole("link", { name: "Flamengo" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Athletico Paranaense" })
    ).toBeInTheDocument();

    // Uma única nova requisição ao /products para tudo
    expect(getProducts).toHaveBeenCalledTimes(2);

    console.error.mockRestore();
  });
});

describe("limites e chamadas da Home", () => {
  // 10 camisas do Athletico (Umbro): todas lançamento e retrô, então
  // alimentam Hero, Lançamentos, Retrô e Brasileirão ao mesmo tempo
  const many = Array.from({ length: 10 }, (_, index) =>
    buildProduct({
      id: 200 + index,
      nome: `Athletico ${index + 1}`,
      lancamento: true,
      category: retro,
      brand: umbro,
    })
  );

  function cardCount(title) {
    return section(title).getAllByRole("heading", { level: 3 }).length;
  }

  test("cada vitrine mostra até 8 camisas e o Hero continua com 6", async () => {
    getProducts.mockResolvedValue(many);

    renderStore();

    await section("Lançamentos").findByText("Athletico 1");
    await section("Camisas Retrô").findByText("Athletico 1");
    await section("Brasileirão").findByText("Athletico 1");

    expect(cardCount("Lançamentos")).toBe(8);
    expect(cardCount("Camisas Retrô")).toBe(8);
    expect(cardCount("Brasileirão")).toBe(8);

    const thumbs = within(screen.getByRole("group", { name: "Camisas" }));

    expect(thumbs.getAllByRole("button")).toHaveLength(6);
  });

  test("a Home não chama mais o GET /home", async () => {
    renderStore();

    await waitForStore();

    expect(getHome).not.toHaveBeenCalled();
  });
});
