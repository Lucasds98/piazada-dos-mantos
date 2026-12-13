import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import HeaderMobile from "./HeaderMobile";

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

function renderMobileMenu() {
  const onClose = jest.fn();

  render(
    <MemoryRouter initialEntries={["/"]}>
      <HeaderMobile open onClose={onClose} />

      <Routes>
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  );

  return onClose;
}

function currentPath() {
  return screen.getByTestId("current-path").textContent;
}

async function getPanel() {
  const panel = within(screen.getByRole("dialog", { name: "Menu" }));

  userEvent.click(await panel.findByRole("button", { name: "Futebol" }));

  return panel;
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

test("a seta expande e recolhe sem navegar nem fechar o menu", async () => {
  const onClose = renderMobileMenu();
  const panel = await getPanel();

  const country = panel.getByRole("button", { name: "Expandir Brasil" });

  userEvent.click(country);

  expect(country).toHaveAttribute("aria-expanded", "true");
  expect(country).toHaveAccessibleName("Recolher Brasil");

  const league = panel.getByRole("button", {
    name: "Expandir Brasileirão Série A",
  });

  userEvent.click(league);

  expect(
    panel.getByRole("link", { name: "Athletico Paranaense" })
  ).toBeInTheDocument();

  userEvent.click(league);

  expect(league).toHaveAttribute("aria-expanded", "false");
  expect(
    panel.queryByRole("link", { name: "Athletico Paranaense" })
  ).not.toBeInTheDocument();

  expect(currentPath()).toBe("/");
  expect(onClose).not.toHaveBeenCalled();
});

test("o nome do país abre a listagem do país e fecha o menu", async () => {
  const onClose = renderMobileMenu();
  const panel = await getPanel();

  const country = panel.getByRole("link", { name: "Brasil" });

  expect(country).toHaveAttribute("href", "/futebol/brasil");

  userEvent.click(country);

  expect(currentPath()).toBe("/futebol/brasil");
  expect(onClose).toHaveBeenCalledTimes(1);
  // O texto não expande o submenu
  expect(
    panel.getByRole("button", { name: "Expandir Brasil" })
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    panel.queryByRole("link", { name: "Brasileirão Série A" })
  ).not.toBeInTheDocument();
});

test("o nome da liga abre a listagem da liga e fecha o menu", async () => {
  const onClose = renderMobileMenu();
  const panel = await getPanel();

  userEvent.click(panel.getByRole("button", { name: "Expandir Argentina" }));
  userEvent.click(panel.getByRole("link", { name: "Liga Profesional" }));

  expect(currentPath()).toBe("/futebol/argentina/liga-profesional");
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(
    panel.queryByRole("link", { name: "Boca Juniors" })
  ).not.toBeInTheDocument();
});

test("o nome do time abre a página do time e fecha o menu", async () => {
  const onClose = renderMobileMenu();
  const panel = await getPanel();

  userEvent.click(panel.getByRole("button", { name: "Expandir Brasil" }));
  userEvent.click(
    panel.getByRole("button", { name: "Expandir Brasileirão Série A" })
  );
  userEvent.click(panel.getByRole("link", { name: "Athletico Paranaense" }));

  expect(currentPath()).toBe(
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense"
  );
  expect(onClose).toHaveBeenCalledTimes(1);
});
