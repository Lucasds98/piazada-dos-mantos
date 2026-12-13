import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import HeaderMobile from "./HeaderMobile";
import Sidebar from "../../Layout/Sidebar/Sidebar";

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

function renderMenu(onClose = jest.fn()) {
  render(
    <MemoryRouter>
      <Sidebar collapsed={false} />
      <HeaderMobile open onClose={onClose} />
    </MemoryRouter>
  );

  return onClose;
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNavigationCache();

  getSports.mockResolvedValue(sports);
  getTeams.mockResolvedValue(teams);

  // Somente o Athletico (id 1) tem camisa visível; o Flamengo (id 9) não
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Home 2026", teamId: 1 }),
    buildProduct({ id: 99, nome: "Camisa Inativa", teamId: 9, ativo: false }),
  ]);
});

test("menu mobile exibe atalhos, busca e a árvore Futebol → Brasil → Liga → Time", async () => {
  const onClose = renderMenu();

  const dialog = screen.getByRole("dialog", { name: "Menu" });

  expect(
    screen.getAllByRole("textbox", { name: "Buscar produtos" }).length
  ).toBeGreaterThan(0);

  // Sidebar e menu mobile usam a mesma carga: uma requisição de cada recurso
  expect(
    await screen.findAllByRole("button", { name: "Futebol" })
  ).toHaveLength(2);
  expect(getSports).toHaveBeenCalledTimes(1);
  expect(getTeams).toHaveBeenCalledTimes(1);
  expect(getProducts).toHaveBeenCalledTimes(1);

  const panel = within(dialog);

  expect(panel.getByRole("link", { name: "Início" })).toHaveAttribute(
    "href",
    "/"
  );

  userEvent.click(panel.getByRole("button", { name: "Futebol" }));
  userEvent.click(panel.getByRole("button", { name: "Expandir Brasil" }));
  userEvent.click(
    panel.getByRole("button", { name: "Expandir Brasileirão Série A" })
  );

  const team = panel.getByRole("link", { name: "Athletico Paranaense" });

  // Time sem produto ativo não aparece no menu
  expect(
    panel.queryByRole("link", { name: "Flamengo" })
  ).not.toBeInTheDocument();

  expect(team).toHaveAttribute(
    "href",
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense"
  );

  userEvent.click(team);

  expect(onClose).toHaveBeenCalled();
});

test("menu mobile fecha com Escape e com o botão X", async () => {
  const onClose = renderMenu();

  await screen.findAllByRole("button", { name: "Futebol" });

  userEvent.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledTimes(1);

  userEvent.click(screen.getByRole("button", { name: "Fechar menu" }));
  expect(onClose).toHaveBeenCalledTimes(2);
});

test("sidebar desktop expande até o time", async () => {
  renderMenu();

  await screen.findAllByRole("button", { name: "Futebol" });

  const sidebar = within(
    screen.getByRole("navigation", { name: "Navegação da loja" })
  );

  // No Sidebar, país e liga têm a seta (expandir) separada do nome (link)
  userEvent.click(sidebar.getByRole("button", { name: "Futebol" }));
  userEvent.click(sidebar.getByRole("button", { name: "Expandir Brasil" }));
  userEvent.click(
    sidebar.getByRole("button", { name: "Expandir Brasileirão Série A" })
  );

  expect(
    sidebar.getByRole("link", { name: "Athletico Paranaense" })
  ).toHaveAttribute(
    "href",
    "/futebol/brasil/brasileirao-serie-a/athletico-paranaense"
  );
});

test("falha na API mantém os atalhos e informa o erro", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getTeams.mockRejectedValue(new Error("offline"));

  renderMenu();

  expect(
    await screen.findByText("Não foi possível carregar os times.")
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("dialog")).getByRole("link", { name: "Início" })
  ).toBeInTheDocument();

  console.error.mockRestore();
});

test("atalhos do menu levam a destinos reais", async () => {
  renderMenu();

  await screen.findAllByRole("button", { name: "Futebol" });

  const panel = within(screen.getByRole("dialog"));

  expect(panel.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/5541999716047"
  );

  // Nenhum link do menu volta para a Home fingindo ser outra página
  const homeLinks = panel
    .getAllByRole("link")
    .filter((link) => link.getAttribute("href") === "/");

  expect(homeLinks.map((link) => link.textContent)).toEqual(["Início"]);

  ["Basquete", "Acessórios", "Novidades", "Pronta Entrega"].forEach((label) =>
    expect(panel.queryByText(label)).not.toBeInTheDocument()
  );
});

test("sem times com camisas a árvore fica vazia e os atalhos continuam", async () => {
  getProducts.mockResolvedValue([]);

  renderMenu();

  await waitFor(() =>
    expect(screen.queryByText("Carregando times...")).not.toBeInTheDocument()
  );

  expect(screen.getAllByRole("link", { name: "WhatsApp" })).toHaveLength(2);
  expect(
    screen.queryByRole("button", { name: "Futebol" })
  ).not.toBeInTheDocument();
});
