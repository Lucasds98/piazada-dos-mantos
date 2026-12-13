import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Sidebar from "./Sidebar";

import { getSports } from "../../../api/sports";
import { getTeams } from "../../../api/teams";
import { getProducts } from "../../../api/products";
import { resetNavigationCache } from "../../../hooks/useNavigation";

import {
  buildProduct,
  sports,
  teams,
} from "../../../testUtils/catalogFixtures";

jest.mock("../../../api/sports", () => ({ getSports: jest.fn() }));
jest.mock("../../../api/teams", () => ({ getTeams: jest.fn() }));
jest.mock("../../../api/products", () => ({ getProducts: jest.fn() }));

function CurrentPath() {
  const location = useLocation();

  return <p data-testid="current-path">{location.pathname}</p>;
}

function renderSidebar() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Sidebar collapsed={false} />

      <Routes>
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  );
}

function currentPath() {
  return screen.getByTestId("current-path").textContent;
}

async function openSport() {
  userEvent.click(await screen.findByRole("button", { name: "Futebol" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNavigationCache();

  getSports.mockResolvedValue(sports);
  getTeams.mockResolvedValue(teams);
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Athletico", teamId: 1 }),
    buildProduct({ id: 93, nome: "Camisa Flamengo", teamId: 9 }),
    buildProduct({ id: 120, nome: "Camisa Boca", teamId: 20 }),
  ]);
});

test("a seta da liga expande e recolhe os times sem navegar", async () => {
  renderSidebar();

  await openSport();
  userEvent.click(screen.getByRole("button", { name: "Expandir Brasil" }));

  const toggle = screen.getByRole("button", {
    name: "Expandir Brasileirão Série A",
  });

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("link", { name: "Athletico Paranaense" })
  ).not.toBeInTheDocument();

  userEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(toggle).toHaveAccessibleName("Recolher Brasileirão Série A");
  expect(
    screen.getByRole("link", { name: "Athletico Paranaense" })
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Flamengo" })).toBeInTheDocument();
  expect(currentPath()).toBe("/");

  userEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("link", { name: "Athletico Paranaense" })
  ).not.toBeInTheDocument();
  expect(currentPath()).toBe("/");
});

test("o nome da liga abre a listagem da liga", async () => {
  renderSidebar();

  await openSport();
  userEvent.click(screen.getByRole("button", { name: "Expandir Brasil" }));

  const league = screen.getByRole("link", { name: "Brasileirão Série A" });

  expect(league).toHaveAttribute("href", "/futebol/brasil/brasileirao-serie-a");

  userEvent.click(league);

  expect(currentPath()).toBe("/futebol/brasil/brasileirao-serie-a");
  // Navegar não expande a liga
  expect(
    screen.queryByRole("link", { name: "Athletico Paranaense" })
  ).not.toBeInTheDocument();
});

test("o nome do time abre a página do time", async () => {
  renderSidebar();

  await openSport();
  userEvent.click(screen.getByRole("button", { name: "Expandir Brasil" }));
  userEvent.click(
    screen.getByRole("button", { name: "Expandir Brasileirão Série A" })
  );
  userEvent.click(screen.getByRole("link", { name: "Athletico Paranaense" }));

  expect(currentPath()).toBe(
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense"
  );
});

test("a mesma regra vale para outros países e ligas", async () => {
  renderSidebar();

  await openSport();

  const nav = within(
    screen.getByRole("navigation", { name: "Navegação da loja" })
  );

  expect(nav.getByRole("link", { name: "Argentina" })).toHaveAttribute(
    "href",
    "/futebol/argentina"
  );

  userEvent.click(nav.getByRole("button", { name: "Expandir Argentina" }));

  expect(nav.getByRole("link", { name: "Liga Profesional" })).toHaveAttribute(
    "href",
    "/futebol/argentina/liga-profesional"
  );

  userEvent.click(
    nav.getByRole("button", { name: "Expandir Liga Profesional" })
  );

  expect(nav.getByRole("link", { name: "Boca Juniors" })).toHaveAttribute(
    "href",
    "/futebol/argentina/liga-profesional/boca-juniors"
  );

  userEvent.click(nav.getByRole("link", { name: "Argentina" }));

  expect(currentPath()).toBe("/futebol/argentina");
});

test("o texto do país navega sem abrir as ligas", async () => {
  renderSidebar();

  await openSport();
  userEvent.click(screen.getByRole("link", { name: "Brasil" }));

  expect(currentPath()).toBe("/futebol/brasil");
  expect(
    screen.getByRole("button", { name: "Expandir Brasil" })
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("link", { name: "Brasileirão Série A" })
  ).not.toBeInTheDocument();
});
