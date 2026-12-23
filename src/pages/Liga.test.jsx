import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";

import Liga from "./Liga";

import { getProducts } from "../api/products";
import { getCountries } from "../api/countries";
import { getLeagues } from "../api/leagues";

import { buildProduct, countries, leagues } from "../testUtils/catalogFixtures";

jest.mock("../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../api/countries", () => ({ getCountries: jest.fn() }));
jest.mock("../api/leagues", () => ({ getLeagues: jest.fn() }));
jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: jest.fn(),
}));

const retro = { id: 2, nome: "Camisas Retrô", slug: "camisas-retro" };

const products = [
  buildProduct({ id: 91, nome: "Camisa Athletico Home", teamId: 1 }),
  buildProduct({
    id: 92,
    nome: "Camisa Athletico Retrô",
    teamId: 1,
    category: retro,
  }),
  buildProduct({ id: 93, nome: "Camisa Flamengo Home", teamId: 9 }),
  buildProduct({
    id: 94,
    nome: "Camisa Flamengo Inativa",
    teamId: 9,
    ativo: false,
  }),
  buildProduct({ id: 120, nome: "Camisa Boca Home", teamId: 20 }),
];

function TimeAberto() {
  const { pais, liga, time } = useParams();

  return (
    <p>
      Time aberto: {pais}/{liga}/{time}
    </p>
  );
}

function ProdutoAberto() {
  const { id } = useParams();

  return <p>Produto aberto: {id}</p>;
}

function renderLiga(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/futebol/:pais" element={<Liga />} />
        <Route path="/futebol/:pais/:liga" element={<Liga />} />
        <Route path="/futebol/:pais/:liga/:time" element={<TimeAberto />} />
        <Route path="/produto/:id" element={<ProdutoAberto />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();

  getProducts.mockResolvedValue(products);
  getCountries.mockResolvedValue(countries);
  getLeagues.mockResolvedValue(leagues);
});

test("liga lista as camisas de todos os seus times, separadas por time", async () => {
  renderLiga("/futebol/brasil/brasileirao-serie-a");

  expect(
    await screen.findByRole("heading", {
      level: 1,
      name: "Brasileirão Série A",
    })
  ).toBeInTheDocument();

  const sections = screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);

  expect(sections).toEqual(["Athletico Paranaense", "Flamengo"]);

  // Todas as categorias do time entram (liga não é categoria de produto)
  expect(screen.getByText("Camisa Athletico Home")).toBeInTheDocument();
  expect(screen.getByText("Camisa Athletico Retrô")).toBeInTheDocument();
  expect(screen.getByText("Camisa Flamengo Home")).toBeInTheDocument();

  expect(screen.queryByText("Camisa Flamengo Inativa")).not.toBeInTheDocument();
  expect(screen.queryByText("Camisa Boca Home")).not.toBeInTheDocument();

  userEvent.click(screen.getByText("Camisa Flamengo Home"));

  expect(screen.getByText("Produto aberto: 93")).toBeInTheDocument();
});

test("outra liga usa a mesma regra", async () => {
  renderLiga("/futebol/argentina/liga-profesional");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Liga Profesional" })
  ).toBeInTheDocument();
  expect(screen.getByText("Camisa Boca Home")).toBeInTheDocument();
  expect(screen.queryByText("Camisa Athletico Home")).not.toBeInTheDocument();
});

test("o nome do time abre a página do time", async () => {
  renderLiga("/futebol/brasil/brasileirao-serie-a");

  const team = await screen.findByRole("link", { name: "Flamengo" });

  expect(team).toHaveAttribute(
    "href",
    "/futebol/brasil/brasileirao-serie-a/flamengo"
  );

  userEvent.click(team);

  expect(
    screen.getByText("Time aberto: brasil/brasileirao-serie-a/flamengo")
  ).toBeInTheDocument();
});

test("na listagem do país, o time leva à página com a liga dele", async () => {
  renderLiga("/futebol/argentina");

  expect(
    await screen.findByRole("link", { name: "Boca Juniors" })
  ).toHaveAttribute("href", "/futebol/argentina/liga-profesional/boca-juniors");
});

test("país lista as camisas de todos os times do país", async () => {
  renderLiga("/futebol/brasil");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Brasil" })
  ).toBeInTheDocument();
  expect(screen.getByText("Camisa Athletico Home")).toBeInTheDocument();
  expect(screen.getByText("Camisa Flamengo Home")).toBeInTheDocument();
  expect(screen.queryByText("Camisa Boca Home")).not.toBeInTheDocument();
  expect(getLeagues).not.toHaveBeenCalled();
});

test("liga sem camisas exibe estado vazio", async () => {
  getProducts.mockResolvedValue(
    products.filter((product) => product.team.countryId === 1)
  );

  renderLiga("/futebol/argentina/liga-profesional");

  const empty = await screen.findByText("Nenhuma camisa disponível.");

  expect(empty).toBeInTheDocument();
  expect(
    within(empty.parentElement).queryByText(/Liga Profesional/)
  ).toBeInTheDocument();
});

test.each([
  ["/futebol/brasil/liga-inexistente", "Liga não encontrada."],
  ["/futebol/pais-inexistente", "País não encontrado."],
  ["/futebol/pais-inexistente/brasileirao-serie-a", "Liga não encontrada."],
  // Liga existente, mas de outro país
  ["/futebol/brasil/liga-profesional", "Liga não encontrada."],
  ["/futebol/argentina/brasileirao-serie-a", "Liga não encontrada."],
])("%s exibe %s", async (path, message) => {
  renderLiga(path);

  expect(await screen.findByText(message)).toBeInTheDocument();
});

test("erro na API permite tentar novamente", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  renderLiga("/futebol/brasil/brasileirao-serie-a");

  userEvent.click(
    await screen.findByRole("button", { name: "Tentar novamente" })
  );

  expect(await screen.findByText("Camisa Athletico Home")).toBeInTheDocument();

  console.error.mockRestore();
});
