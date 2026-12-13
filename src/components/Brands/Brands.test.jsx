import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Brands from "./Brands";

import { getBrands } from "../../api/brands";
import { getProducts } from "../../api/products";

import { brands, buildProduct } from "../../testUtils/catalogFixtures";

jest.mock("../../api/brands", () => ({ getBrands: jest.fn() }));
jest.mock("../../api/products", () => ({ getProducts: jest.fn() }));

const umbro = { id: 4, nome: "Umbro", slug: "umbro" };
const nike = { id: 2, nome: "Nike", slug: "nike" };
const penalty = { id: 7, nome: "Penalty", slug: "penalty" };
const inativa = { id: 9, nome: "Marca Inativa", slug: "marca-inativa" };

// Umbro e Penalty têm produtos ativos; a Nike só um inativo; a marca inativa
// tem produto ativo, mas a marca não está disponível
const products = [
  buildProduct({ id: 91, nome: "Athletico Home", brand: umbro }),
  buildProduct({ id: 92, nome: "Athletico Away", brand: umbro }),
  buildProduct({ id: 93, nome: "Camisa Penalty", brand: penalty }),
  buildProduct({ id: 94, nome: "Nike Inativa", brand: nike, ativo: false }),
  buildProduct({ id: 95, nome: "Camisa Marca Inativa", brand: inativa }),
];

function CurrentPath() {
  const location = useLocation();

  return <p data-testid="current-path">{location.pathname}</p>;
}

function renderBrands() {
  const { container } = render(
    <MemoryRouter initialEntries={["/"]}>
      <Brands />

      <Routes>
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  );

  return container;
}

beforeEach(() => {
  jest.clearAllMocks();

  getBrands.mockResolvedValue(brands);
  getProducts.mockResolvedValue(products);
});

test("exibe somente marcas ativas com produtos, com link para a marca", async () => {
  renderBrands();

  expect(await screen.findByRole("link", { name: "Umbro" })).toHaveAttribute(
    "href",
    "/marca/umbro"
  );
  expect(screen.getByRole("link", { name: "Penalty" })).toHaveAttribute(
    "href",
    "/marca/penalty"
  );

  expect(screen.getAllByRole("link")).toHaveLength(2);
});

test("marcas sem produto ativo não aparecem", async () => {
  renderBrands();

  await screen.findByRole("link", { name: "Umbro" });

  // Nike: somente produto inativo; Marca Inativa: marca desativada
  expect(screen.queryByText("Nike")).not.toBeInTheDocument();
  expect(screen.queryByText("Marca Inativa")).not.toBeInTheDocument();
});

test("exibe o logo existente retornado pela API", async () => {
  const container = renderBrands();

  await screen.findByRole("link", { name: "Umbro" });

  const logos = [...container.querySelectorAll("img.brand-button-logo")];

  expect(logos.map((logo) => logo.getAttribute("src"))).toEqual([
    "https://cdn.exemplo.test/brands/umbro.png",
  ]);
});

test("marca sem logo aparece somente com o nome", async () => {
  renderBrands();

  const penaltyLink = await screen.findByRole("link", { name: "Penalty" });

  expect(penaltyLink.querySelector("img")).toBeNull();
  expect(penaltyLink).toHaveTextContent("Penalty");
  expect(penaltyLink).toHaveClass("brand-button");
});

test("logo que não carrega é ocultado e o nome continua visível", async () => {
  const container = renderBrands();

  await screen.findByRole("link", { name: "Umbro" });

  fireEvent.error(container.querySelector("img[src*='umbro']"));

  expect(container.querySelector("img[src*='umbro']")).toBeNull();
  expect(screen.getByRole("link", { name: "Umbro" })).toBeInTheDocument();
});

test("clicar na marca abre a listagem de produtos da marca", async () => {
  renderBrands();

  userEvent.click(await screen.findByRole("link", { name: "Penalty" }));

  expect(screen.getByTestId("current-path")).toHaveTextContent(
    "/marca/penalty"
  );
});

test("exibe o carregamento enquanto a API responde", () => {
  getBrands.mockReturnValue(new Promise(() => {}));

  renderBrands();

  expect(screen.getByRole("status")).toHaveTextContent("Carregando marcas...");
});

test("sem marcas com produtos exibe estado vazio", async () => {
  getProducts.mockResolvedValue([]);

  renderBrands();

  expect(
    await screen.findByText("Nenhuma marca disponível no momento.")
  ).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

test("erro na API exibe mensagem e permite tentar novamente", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  renderBrands();

  userEvent.click(
    await screen.findByRole("button", { name: "Tentar novamente" })
  );

  expect(
    await screen.findByRole("link", { name: "Umbro" })
  ).toBeInTheDocument();

  console.error.mockRestore();
});

// O título "Marcas" aparece (e nomeia a região) em todos os estados
function expectBrandsTitle() {
  expect(
    screen.getByRole("heading", { level: 2, name: "Marcas" })
  ).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Marcas" })).toBeInTheDocument();
}

test("exibe o título Marcas com as marcas carregadas", async () => {
  renderBrands();

  await screen.findByRole("link", { name: "Umbro" });

  expectBrandsTitle();
});

test("exibe o título Marcas durante o carregamento", () => {
  getBrands.mockReturnValue(new Promise(() => {}));

  renderBrands();

  expectBrandsTitle();
});

test("exibe o título Marcas no estado vazio", async () => {
  getProducts.mockResolvedValue([]);

  renderBrands();

  await screen.findByText("Nenhuma marca disponível no momento.");

  expectBrandsTitle();
});

test("exibe o título Marcas no estado de erro", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockRejectedValueOnce(new Error("Network Error"));

  renderBrands();

  await screen.findByText("Não foi possível carregar as marcas.");

  expectBrandsTitle();

  console.error.mockRestore();
});
