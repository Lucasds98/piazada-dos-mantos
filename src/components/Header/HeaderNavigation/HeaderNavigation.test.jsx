import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import HeaderNavigation from "./HeaderNavigation";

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

function renderNavigation() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <HeaderNavigation />

      <Routes>
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  );
}

function currentPath() {
  return screen.getByTestId("current-path").textContent;
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNavigationCache();

  getSports.mockResolvedValue(sports);
  getTeams.mockResolvedValue(teams);
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Athletico", teamId: 1 }),
    buildProduct({ id: 120, nome: "Camisa Boca", teamId: 20 }),
  ]);
});

test("a seta do país abre e fecha as ligas sem navegar", async () => {
  renderNavigation();

  const toggle = await screen.findByRole("button", { name: "Expandir Brasil" });

  expect(
    screen.queryByRole("link", { name: "Brasileirão Série A" })
  ).not.toBeInTheDocument();

  userEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(toggle).toHaveAccessibleName("Recolher Brasil");
  expect(
    screen.getByRole("link", { name: "Brasileirão Série A" })
  ).toBeInTheDocument();
  expect(currentPath()).toBe("/");

  userEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("link", { name: "Brasileirão Série A" })
  ).not.toBeInTheDocument();
  expect(currentPath()).toBe("/");
});

test("o texto do país navega para a listagem sem abrir as ligas", async () => {
  renderNavigation();

  const country = await screen.findByRole("link", { name: "Brasil" });

  expect(country).toHaveAttribute("href", "/futebol/brasil");

  userEvent.click(country);

  expect(currentPath()).toBe("/futebol/brasil");
  expect(
    screen.getByRole("button", { name: "Expandir Brasil" })
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("link", { name: "Brasileirão Série A" })
  ).not.toBeInTheDocument();
});

test("o texto da liga navega sem abrir os times; a seta mostra os times", async () => {
  renderNavigation();

  userEvent.click(
    await screen.findByRole("button", { name: "Expandir Brasil" })
  );
  userEvent.click(screen.getByRole("link", { name: "Brasileirão Série A" }));

  expect(currentPath()).toBe("/futebol/brasil/brasileirao-serie-a");
  expect(
    screen.queryByRole("link", { name: "Athletico Paranaense" })
  ).not.toBeInTheDocument();

  userEvent.click(
    screen.getByRole("button", { name: "Expandir Brasileirão Série A" })
  );
  userEvent.click(screen.getByRole("link", { name: "Athletico Paranaense" }));

  expect(currentPath()).toBe(
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense"
  );
});

test("a mesma regra vale para outros países", async () => {
  renderNavigation();

  expect(
    await screen.findByRole("link", { name: "Argentina" })
  ).toHaveAttribute("href", "/futebol/argentina");

  userEvent.click(screen.getByRole("button", { name: "Expandir Argentina" }));

  expect(
    screen.getByRole("link", { name: "Liga Profesional" })
  ).toHaveAttribute("href", "/futebol/argentina/liga-profesional");
});
