import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Hero from "./Hero";

import { getProducts } from "../../api/products";
import { getSports } from "../../api/sports";
import { getTeams } from "../../api/teams";
import { resetNavigationCache } from "../../hooks/useNavigation";

import { buildProduct, sports, teams } from "../../testUtils/catalogFixtures";

jest.mock("../../api/products", () => ({ getProducts: jest.fn() }));
jest.mock("../../api/sports", () => ({ getSports: jest.fn() }));
jest.mock("../../api/teams", () => ({ getTeams: jest.fn() }));

function renderHero() {
  return render(
    <MemoryRouter>
      <Hero />
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNavigationCache();

  getSports.mockResolvedValue(sports);
  getTeams.mockResolvedValue(teams);

  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

test("exibe somente produtos ativos marcados como lançamento", async () => {
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Home 2026", lancamento: true }),
    buildProduct({ id: 92, nome: "Camisa Away 2026", lancamento: true }),
    buildProduct({ id: 93, nome: "Camisa Home 2025", lancamento: false }),
    buildProduct({
      id: 94,
      nome: "Camisa Inativa",
      lancamento: true,
      ativo: false,
    }),
  ]);

  renderHero();

  expect(await screen.findByText("Lançamentos")).toBeInTheDocument();

  const thumbs = screen.getByRole("group", { name: "Camisas" });

  expect(within(thumbs).getAllByRole("button")).toHaveLength(2);
  expect(screen.queryByText("Camisa Home 2025")).not.toBeInTheDocument();
  expect(screen.queryByText("Camisa Inativa")).not.toBeInTheDocument();

  const title = screen.getByRole("heading", { level: 1 }).textContent;
  const current = title === "Camisa Home 2026" ? 91 : 92;

  expect(
    screen.getByRole("link", { name: "Explorar Camisas" })
  ).toHaveAttribute("href", `/produto/${current}`);

  expect(
    await screen.findByRole("link", { name: /Ver Coleção/ })
  ).toHaveAttribute(
    "href",
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense"
  );
});

test("sem lançamentos usa camisas reais sem classificá-las como lançamento", async () => {
  getProducts.mockResolvedValue([
    buildProduct({ id: 93, nome: "Camisa Home 2025", lancamento: false }),
    buildProduct({ id: 94, nome: "Camisa Sem Imagem", semImagem: true }),
  ]);

  renderHero();

  expect(await screen.findByText("Camisas do catálogo")).toBeInTheDocument();
  expect(screen.queryByText("Lançamentos")).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 1, name: "Camisa Home 2025" })
  ).toBeInTheDocument();
  expect(screen.queryByText("Camisa Sem Imagem")).not.toBeInTheDocument();
});

test("sem produtos exibe o estado vazio", async () => {
  getProducts.mockResolvedValue([]);

  renderHero();

  expect(
    await screen.findByText("Novas camisas chegando em breve.")
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Explorar Camisas" })
  ).not.toBeInTheDocument();
});

test("em caso de erro permite tentar novamente", async () => {
  getProducts.mockRejectedValueOnce(new Error("offline"));
  // Demais chamadas (menu e nova tentativa) respondem normalmente
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Home 2026", lancamento: true }),
  ]);

  renderHero();

  userEvent.click(
    await screen.findByRole("button", { name: "Tentar novamente" })
  );

  expect(
    await screen.findByRole("heading", { level: 1, name: "Camisa Home 2026" })
  ).toBeInTheDocument();
});

test("os controles trocam a camisa em destaque", async () => {
  getProducts.mockResolvedValue([
    buildProduct({
      id: 91,
      nome: "Camisa A",
      lancamento: true,
      createdAt: "2026-10-02T00:00:00.000Z",
    }),
    buildProduct({
      id: 92,
      nome: "Camisa B",
      lancamento: true,
      createdAt: "2026-10-01T00:00:00.000Z",
    }),
  ]);

  renderHero();

  expect(
    await screen.findByRole("heading", { level: 1, name: "Camisa A" })
  ).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "Próxima camisa" }));

  expect(
    screen.getByRole("heading", { level: 1, name: "Camisa B" })
  ).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: /^1 de 2/ }));

  expect(
    screen.getByRole("heading", { level: 1, name: "Camisa A" })
  ).toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "Pausar rotação" }));

  expect(
    screen.getByRole("button", { name: "Retomar rotação" })
  ).toBeInTheDocument();
});
