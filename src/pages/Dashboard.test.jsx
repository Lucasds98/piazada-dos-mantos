import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Dashboard from "./Dashboard";

import { getProducts } from "../api/products";
import { getHome } from "../api/home";
import { getCategories } from "../api/categories";
import { getCountries } from "../api/countries";
import { getLeagues } from "../api/leagues";
import { getBrands } from "../api/brands";
import { getSports } from "../api/sports";
import { getTeams } from "../api/teams";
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

const TITLE = "Lançamentos";
const RETRO_TITLE = "Camisas Retrô";

const retro = { id: 2, nome: "Camisas Retrô", slug: "camisas-retro" };

const categories = [
  { id: 1, nome: "Camisas", slug: "camisas", ativo: true, deletedAt: null },
  { ...retro, ativo: true, deletedAt: null },
];

function CurrentPath() {
  const location = useLocation();

  return <p data-testid="current-path">{location.pathname}</p>;
}

function renderHome() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>
  );
}

async function findSection(title) {
  const heading = await screen.findByRole("heading", { name: title });

  return within(heading.closest("section"));
}

async function findLaunchesSection() {
  const heading = await screen.findByRole("heading", { name: TITLE });

  return within(heading.closest("section"));
}

function priceTexts(section) {
  return section
    .queryAllByText(/R\$/)
    .map((item) => item.textContent.replace(/\s+/g, " "));
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNavigationCache();

  // GET /home ainda não devolve seções
  getHome.mockResolvedValue({});
  getSports.mockResolvedValue(sports);
  getTeams.mockResolvedValue(teams);
  getCategories.mockResolvedValue(categories);
  getCountries.mockResolvedValue(countries);
  getLeagues.mockResolvedValue(leagues);
  getBrands.mockResolvedValue(brands);
});

test("exibe os lançamentos ativos da API com imagem e preço", async () => {
  getProducts.mockResolvedValue([
    buildProduct({
      id: 91,
      nome: "Camisa Home 2026",
      lancamento: true,
      preco: "159.99",
    }),
    buildProduct({
      id: 92,
      nome: "Camisa Away 2026",
      lancamento: true,
      preco: "169.99",
    }),
    buildProduct({ id: 93, nome: "Camisa Home 2025", preco: "149.99" }),
    buildProduct({
      id: 94,
      nome: "Camisa Lançamento Inativa",
      lancamento: true,
      ativo: false,
    }),
  ]);

  renderHome();

  const section = await findLaunchesSection();

  expect(await section.findByText("Camisa Home 2026")).toBeInTheDocument();
  expect(section.getByText("Camisa Away 2026")).toBeInTheDocument();
  expect(section.queryByText("Camisa Home 2025")).not.toBeInTheDocument();
  expect(
    section.queryByText("Camisa Lançamento Inativa")
  ).not.toBeInTheDocument();

  expect(
    section.getByRole("img", { name: "Camisa Home 2026" })
  ).toHaveAttribute("src", "/images/variants/91/00.jpg");
  expect(priceTexts(section)).toEqual(["R$ 159,99", "R$ 169,99"]);

  userEvent.click(section.getByText("Camisa Away 2026"));

  expect(screen.getByTestId("current-path")).toHaveTextContent("/produto/92");
});

test("lançamento sem preço aparece sem valor", async () => {
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Sem Preço", lancamento: true }),
  ]);

  renderHome();

  const section = await findLaunchesSection();

  expect(await section.findByText("Camisa Sem Preço")).toBeInTheDocument();
  expect(priceTexts(section)).toEqual([]);
});

test("exibe o carregamento enquanto a API responde", async () => {
  getProducts.mockReturnValue(new Promise(() => {}));

  renderHome();

  const heading = await screen.findByRole("heading", { name: TITLE });
  const section = heading.closest("section");

  expect(section).toHaveAttribute("aria-busy", "true");
  expect(within(section).getByRole("status")).toHaveTextContent(
    "Carregando..."
  );
});

test("sem lançamentos exibe estado vazio e nenhum produto inventado", async () => {
  getProducts.mockResolvedValue([
    buildProduct({ id: 93, nome: "Camisa Home 2025", preco: "149.99" }),
  ]);

  renderHome();

  const section = await findLaunchesSection();

  expect(
    await section.findByText(
      "Nenhum lançamento disponível no momento. Volte em breve."
    )
  ).toBeInTheDocument();
  expect(section.queryByText("Camisa Home 2025")).not.toBeInTheDocument();
  expect(
    section.queryByRole("button", { name: /Ver todas/ })
  ).not.toBeInTheDocument();
});

test("erro na API exibe mensagem e permite tentar novamente", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});

  // Falha a carga da seção; Hero e menu também usam GET /products
  getProducts.mockRejectedValue(new Error("Network Error"));

  renderHome();

  const section = await findLaunchesSection();

  expect(
    await section.findByText("Não foi possível carregar as camisas.")
  ).toBeInTheDocument();

  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Home 2026", lancamento: true }),
  ]);

  userEvent.click(section.getByRole("button", { name: "Tentar novamente" }));

  expect(
    await (await findLaunchesSection()).findByText("Camisa Home 2026")
  ).toBeInTheDocument();

  console.error.mockRestore();
});

test("'Ver todas' abre a listagem de lançamentos", async () => {
  getProducts.mockResolvedValue([
    buildProduct({ id: 91, nome: "Camisa Home 2026", lancamento: true }),
  ]);

  renderHome();

  const section = await findLaunchesSection();

  userEvent.click(await section.findByRole("button", { name: /Ver todas/ }));

  expect(screen.getByTestId("current-path")).toHaveTextContent(
    "/categoria/lancamentos"
  );
});

describe("seção Camisas Retrô", () => {
  test("exibe as camisas reais da categoria retrô com imagem e preço", async () => {
    getProducts.mockResolvedValue([
      buildProduct({
        id: 98,
        nome: "Camisa Athletico Home 2018",
        category: retro,
        preco: "179.99",
      }),
      buildProduct({
        id: 132,
        nome: "Camisa Atlético Retrô 95/96",
        category: retro,
        preco: "189.99",
      }),
      buildProduct({ id: 91, nome: "Camisa Home 2026", preco: "159.99" }),
      buildProduct({
        id: 99,
        nome: "Camisa Retrô Inativa",
        category: retro,
        ativo: false,
      }),
    ]);

    renderHome();

    const section = await findSection(RETRO_TITLE);

    expect(
      await section.findByText("Camisa Athletico Home 2018")
    ).toBeInTheDocument();
    expect(
      section.getByText("Camisa Atlético Retrô 95/96")
    ).toBeInTheDocument();
    expect(section.queryByText("Camisa Home 2026")).not.toBeInTheDocument();
    expect(section.queryByText("Camisa Retrô Inativa")).not.toBeInTheDocument();

    expect(
      section.getByRole("img", { name: "Camisa Athletico Home 2018" })
    ).toHaveAttribute("src", "/images/variants/98/00.jpg");
    expect(priceTexts(section)).toEqual(["R$ 179,99", "R$ 189,99"]);

    userEvent.click(section.getByText("Camisa Atlético Retrô 95/96"));

    expect(screen.getByTestId("current-path")).toHaveTextContent(
      "/produto/132"
    );
  });

  test("camisa retrô sem preço aparece sem valor", async () => {
    getProducts.mockResolvedValue([
      buildProduct({ id: 98, nome: "Retrô Sem Preço", category: retro }),
    ]);

    renderHome();

    const section = await findSection(RETRO_TITLE);

    expect(await section.findByText("Retrô Sem Preço")).toBeInTheDocument();
    expect(priceTexts(section)).toEqual([]);
  });

  test("exibe o carregamento enquanto a API responde", async () => {
    getProducts.mockReturnValue(new Promise(() => {}));

    renderHome();

    const heading = await screen.findByRole("heading", { name: RETRO_TITLE });
    const section = heading.closest("section");

    expect(section).toHaveAttribute("aria-busy", "true");
    expect(within(section).getByRole("status")).toHaveTextContent(
      "Carregando..."
    );
  });

  test("sem camisas retrô exibe estado vazio", async () => {
    getProducts.mockResolvedValue([
      buildProduct({ id: 91, nome: "Camisa Home 2026", preco: "159.99" }),
    ]);

    renderHome();

    const section = await findSection(RETRO_TITLE);

    expect(
      await section.findByText(
        "Nenhuma camisa retrô disponível no momento. Volte em breve."
      )
    ).toBeInTheDocument();
    expect(section.queryByText("Camisa Home 2026")).not.toBeInTheDocument();
    expect(
      section.queryByRole("button", { name: /Ver todas/ })
    ).not.toBeInTheDocument();
  });

  test("categoria retrô inexistente ou inativa exibe estado vazio", async () => {
    getCategories.mockResolvedValue([categories[0]]);
    getProducts.mockResolvedValue([
      buildProduct({ id: 98, nome: "Camisa Retrô", category: retro }),
    ]);

    renderHome();

    const section = await findSection(RETRO_TITLE);

    expect(
      await section.findByText(
        "Nenhuma camisa retrô disponível no momento. Volte em breve."
      )
    ).toBeInTheDocument();
    expect(section.queryByText("Camisa Retrô")).not.toBeInTheDocument();
  });

  test("erro na API exibe mensagem e permite tentar novamente", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    getCategories.mockRejectedValue(new Error("Network Error"));
    getProducts.mockResolvedValue([
      buildProduct({
        id: 98,
        nome: "Camisa Athletico Home 2018",
        category: retro,
      }),
    ]);

    renderHome();

    const section = await findSection(RETRO_TITLE);

    expect(
      await section.findByText("Não foi possível carregar as camisas.")
    ).toBeInTheDocument();

    getCategories.mockResolvedValue(categories);

    userEvent.click(section.getByRole("button", { name: "Tentar novamente" }));

    expect(
      await (
        await findSection(RETRO_TITLE)
      ).findByText("Camisa Athletico Home 2018")
    ).toBeInTheDocument();

    console.error.mockRestore();
  });

  test("Ver todas abre a listagem completa de camisas retrô", async () => {
    getProducts.mockResolvedValue([
      buildProduct({ id: 98, nome: "Camisa Retrô", category: retro }),
    ]);

    renderHome();

    const section = await findSection(RETRO_TITLE);

    userEvent.click(await section.findByRole("button", { name: /Ver todas/ }));

    expect(screen.getByTestId("current-path")).toHaveTextContent(
      "/categoria/camisas-retro"
    );
  });
});

describe("seção Brasileirão", () => {
  const BRASILEIRAO_TITLE = "Brasileirão";

  const treino = { id: 3, nome: "Treino", slug: "treino" };

  function cardNames(section) {
    return section
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
  }

  test("exibe camisas de todos os times da liga, de qualquer categoria", async () => {
    getProducts.mockResolvedValue([
      buildProduct({
        id: 91,
        nome: "Athletico Home 2026",
        teamId: 1,
        preco: "159.99",
      }),
      buildProduct({
        id: 92,
        nome: "Athletico Retrô 2001",
        teamId: 1,
        category: retro,
        preco: "179.99",
      }),
      buildProduct({
        id: 93,
        nome: "Athletico Treino 2024",
        teamId: 1,
        category: treino,
        preco: "149.99",
      }),
      buildProduct({
        id: 94,
        nome: "Flamengo Home 2026",
        teamId: 9,
        preco: "199.99",
      }),
      // Time de outra liga/país e produto inativo ficam de fora
      buildProduct({ id: 120, nome: "Boca Home 2026", teamId: 20 }),
      buildProduct({
        id: 95,
        nome: "Flamengo Inativa",
        teamId: 9,
        ativo: false,
      }),
    ]);

    renderHome();

    const section = await findSection(BRASILEIRAO_TITLE);

    await section.findByText("Athletico Home 2026");

    // Times intercalados: um card de cada time por vez
    expect(cardNames(section)).toEqual([
      "Athletico Home 2026",
      "Flamengo Home 2026",
      "Athletico Retrô 2001",
      "Athletico Treino 2024",
    ]);

    expect(
      section.getByRole("img", { name: "Flamengo Home 2026" })
    ).toHaveAttribute("src", "/images/variants/94/00.jpg");
    expect(priceTexts(section)).toEqual([
      "R$ 159,99",
      "R$ 199,99",
      "R$ 179,99",
      "R$ 149,99",
    ]);

    userEvent.click(section.getByText("Athletico Treino 2024"));

    expect(screen.getByTestId("current-path")).toHaveTextContent("/produto/93");
  });

  test("camisa do Brasileirão sem preço aparece sem valor", async () => {
    getProducts.mockResolvedValue([
      buildProduct({ id: 91, nome: "Athletico Sem Preço", teamId: 1 }),
    ]);

    renderHome();

    const section = await findSection(BRASILEIRAO_TITLE);

    expect(await section.findByText("Athletico Sem Preço")).toBeInTheDocument();
    expect(priceTexts(section)).toEqual([]);
  });

  test("exibe o carregamento enquanto a API responde", async () => {
    getProducts.mockReturnValue(new Promise(() => {}));

    renderHome();

    const heading = await screen.findByRole("heading", {
      name: BRASILEIRAO_TITLE,
    });
    const section = heading.closest("section");

    expect(section).toHaveAttribute("aria-busy", "true");
    expect(within(section).getByRole("status")).toHaveTextContent(
      "Carregando..."
    );
  });

  test("sem camisas dos times da liga exibe estado vazio", async () => {
    getProducts.mockResolvedValue([
      buildProduct({ id: 120, nome: "Boca Home 2026", teamId: 20 }),
    ]);

    renderHome();

    const section = await findSection(BRASILEIRAO_TITLE);

    expect(
      await section.findByText(
        "Nenhuma camisa do Brasileirão disponível no momento. Volte em breve."
      )
    ).toBeInTheDocument();
    expect(section.queryByText("Boca Home 2026")).not.toBeInTheDocument();
    expect(
      section.queryByRole("button", { name: /Ver todas/ })
    ).not.toBeInTheDocument();
  });

  test("liga inexistente ou inativa exibe estado vazio", async () => {
    getLeagues.mockResolvedValue([leagues[1]]);
    getProducts.mockResolvedValue([
      buildProduct({ id: 91, nome: "Athletico Home 2026", teamId: 1 }),
    ]);

    renderHome();

    const section = await findSection(BRASILEIRAO_TITLE);

    expect(
      await section.findByText(
        "Nenhuma camisa do Brasileirão disponível no momento. Volte em breve."
      )
    ).toBeInTheDocument();
  });

  test("erro na API exibe mensagem e permite tentar novamente", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    getLeagues.mockRejectedValue(new Error("Network Error"));
    getProducts.mockResolvedValue([
      buildProduct({ id: 91, nome: "Athletico Home 2026", teamId: 1 }),
    ]);

    renderHome();

    const section = await findSection(BRASILEIRAO_TITLE);

    expect(
      await section.findByText("Não foi possível carregar as camisas.")
    ).toBeInTheDocument();

    getLeagues.mockResolvedValue(leagues);

    userEvent.click(section.getByRole("button", { name: "Tentar novamente" }));

    expect(
      await (
        await findSection(BRASILEIRAO_TITLE)
      ).findByText("Athletico Home 2026")
    ).toBeInTheDocument();

    console.error.mockRestore();
  });

  test("Ver todas abre a página da liga", async () => {
    getProducts.mockResolvedValue([
      buildProduct({ id: 91, nome: "Athletico Home 2026", teamId: 1 }),
    ]);

    renderHome();

    const section = await findSection(BRASILEIRAO_TITLE);

    userEvent.click(await section.findByRole("button", { name: /Ver todas/ }));

    expect(screen.getByTestId("current-path")).toHaveTextContent(
      "/futebol/brasil/brasileirao-serie-a"
    );
  });
});

describe("seção Marcas", () => {
  test("exibe somente as marcas com produtos, com link para a marca", async () => {
    getProducts.mockResolvedValue([
      buildProduct({
        id: 91,
        nome: "Athletico Home",
        brand: { id: 4, nome: "Umbro", slug: "umbro" },
      }),
      buildProduct({
        id: 93,
        nome: "Camisa Penalty",
        brand: { id: 7, nome: "Penalty", slug: "penalty" },
      }),
    ]);

    renderHome();

    const section = within(
      await screen.findByRole("region", { name: "Marcas" })
    );

    expect(await section.findByRole("link", { name: "Umbro" })).toHaveAttribute(
      "href",
      "/marca/umbro"
    );
    expect(section.getByRole("link", { name: "Penalty" })).toHaveAttribute(
      "href",
      "/marca/penalty"
    );
    // Nike está ativa, mas sem produtos; Marca Inativa está desativada
    expect(section.queryByText("Nike")).not.toBeInTheDocument();
    expect(section.queryByText("Marca Inativa")).not.toBeInTheDocument();

    userEvent.click(section.getByRole("link", { name: "Umbro" }));

    expect(screen.getByTestId("current-path")).toHaveTextContent(
      "/marca/umbro"
    );
  });
});

describe("seção Benefícios", () => {
  test("aparece na Home junto com as demais seções", async () => {
    getProducts.mockResolvedValue([
      buildProduct({
        id: 91,
        nome: "Athletico Home 2026",
        lancamento: true,
        brand: { id: 4, nome: "Umbro", slug: "umbro" },
      }),
    ]);

    renderHome();

    const benefits = within(screen.getByRole("region", { name: "Benefícios" }));

    expect(benefits.getAllByRole("listitem")).toHaveLength(4);
    expect(benefits.getByText("Atendimento pelo WhatsApp")).toBeInTheDocument();

    // As vitrines continuam carregando normalmente
    expect(
      await (await findSection(TITLE)).findByText("Athletico Home 2026")
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: RETRO_TITLE })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Brasileirão" })
    ).toBeInTheDocument();
    expect(
      await within(screen.getByRole("region", { name: "Marcas" })).findByRole(
        "link",
        { name: "Umbro" }
      )
    ).toBeInTheDocument();
  });
});

describe("acessibilidade das vitrines", () => {
  const sections = [
    ["Lançamentos", "⭐", "/categoria/lancamentos"],
    ["Camisas Retrô", "🏆", "/categoria/camisas-retro"],
    ["Brasileirão", "⚽", "/futebol/brasil/brasileirao-serie-a"],
  ];

  beforeEach(() => {
    getProducts.mockResolvedValue([
      buildProduct({
        id: 91,
        nome: "Athletico Retrô Lançamento",
        lancamento: true,
        category: retro,
      }),
    ]);
  });

  test.each(sections)(
    "título %s: o emoji continua visível, mas não entra no nome acessível",
    async (titulo, icone) => {
      renderHome();

      const heading = await screen.findByRole("heading", {
        level: 2,
        name: titulo,
      });

      expect(heading).toHaveTextContent(`${icone} ${titulo}`);

      const emoji = within(heading).getByText(icone);

      expect(emoji).toHaveAttribute("aria-hidden", "true");
    }
  );

  test.each(sections)(
    "Ver todas de %s identifica a seção e mantém o destino",
    async (titulo, _icone, destino) => {
      renderHome();

      const section = await findSection(titulo);

      const button = await section.findByRole("button", {
        name: `Ver todas: ${titulo}`,
      });

      // Texto visível preservado
      expect(button).toHaveTextContent("Ver todas →");

      userEvent.click(button);

      expect(screen.getByTestId("current-path")).toHaveTextContent(destino);
    }
  );

  test("os botões Ver todas têm nomes diferentes entre si", async () => {
    renderHome();

    await (
      await findSection("Brasileirão")
    ).findByRole("button", {
      name: /Ver todas/,
    });

    const names = screen
      .getAllByRole("button", { name: /^Ver todas/ })
      .map((button) => button.getAttribute("aria-label"));

    expect(names).toEqual([
      "Ver todas: Lançamentos",
      "Ver todas: Camisas Retrô",
      "Ver todas: Brasileirão",
    ]);
  });
});
