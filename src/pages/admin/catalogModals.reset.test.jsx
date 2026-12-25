import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Countries from "./Countries";
import Sports from "./Sports";
import Leagues from "./Leagues";
import Teams from "./Teams";
import Brands from "./Brands";
import Categories from "./Categories";

// Páginas reais (página + modal) com os hooks de dados simulados.
// Dados e IDs fictícios: nada vem da API real.
const mockSaves = {
  country: jest.fn(),
  sport: jest.fn(),
  league: jest.fn(),
  team: jest.fn(),
  brand: jest.fn(),
  category: jest.fn(),
};

const mockData = {
  countries: [
    {
      id: 81,
      nome: "País Fictício",
      codigo: "PF",
      slug: "pais-ficticio",
      ativo: true,
    },
  ],
  sports: [
    { id: 71, nome: "Esporte Fictício", slug: "esporte-ficticio", ativo: true },
  ],
  leagues: [
    {
      id: 91,
      nome: "Liga Fictícia",
      slug: "liga-ficticia",
      logo: "https://exemplo.invalid/liga.png",
      sportId: 71,
      countryId: 81,
      ativo: true,
    },
  ],
  teams: [
    {
      id: 61,
      nome: "Time Fictício",
      slug: "time-ficticio",
      logo: "https://exemplo.invalid/time.png",
      leagueId: 91,
      countryId: 81,
      ativo: true,
    },
  ],
  brands: [
    {
      id: 51,
      nome: "Marca Fictícia",
      slug: "marca-ficticia",
      logo: "https://exemplo.invalid/marca.png",
      ativo: true,
    },
  ],
  categories: [
    {
      id: 41,
      nome: "Categoria Fictícia",
      slug: "categoria-ficticia",
      ativo: true,
    },
  ],
};

jest.mock("../../hooks/useCountries", () => () => ({
  countries: mockData.countries,
  loading: false,
  saveCountry: mockSaves.country,
  removeCountry: jest.fn(),
}));
jest.mock("../../hooks/useSports", () => () => ({
  sports: mockData.sports,
  loading: false,
  saveSport: mockSaves.sport,
  removeSport: jest.fn(),
}));
jest.mock("../../hooks/useLeague", () => () => ({
  leagues: mockData.leagues,
  loading: false,
  saveLeague: mockSaves.league,
  removeLeague: jest.fn(),
}));
// A tela de Times usa a listagem paginada do admin (useAdminTeams)
jest.mock("../../hooks/useAdminTeams", () => () => ({
  teams: mockData.teams,
  total: mockData.teams.length,
  totalPages: 1,
  loading: false,
  error: null,
  reload: jest.fn(),
  saveTeam: mockSaves.team,
  removeTeam: jest.fn(),
}));
jest.mock("../../hooks/useBrands", () => () => ({
  brands: mockData.brands,
  loading: false,
  saveBrand: mockSaves.brand,
  removeBrand: jest.fn(),
}));
jest.mock("../../hooks/useCategories", () => () => ({
  categories: mockData.categories,
  loading: false,
  saveCategory: mockSaves.category,
  removeCategory: jest.fn(),
}));

beforeEach(() => {
  Object.values(mockSaves).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue(undefined);
  });
});

// Campo pelo rótulo (o <label> dos componentes Ui não é associado ao campo)
const campo = (rotulo) =>
  within(document.querySelector(".mantos-modal"))
    .getByText(rotulo, { selector: "label" })
    .closest(".mantos-input-wrapper, .mantos-select-wrapper")
    .querySelector("input, select");

const modalAberto = () => document.querySelector(".mantos-modal") !== null;

function abrirNovo(botao) {
  userEvent.click(screen.getByRole("button", { name: botao }));
}

function abrirEdicao() {
  userEvent.click(screen.getByTitle("Editar"));
}

function cancelar() {
  userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
}

const casos = [
  {
    nome: "Países",
    Pagina: Countries,
    botao: "Novo País",
    save: "country",
    registro: mockData.countries[0],
    textos: { Nome: "nome", Código: "codigo", Slug: "slug" },
    selects: {},
    preencher: { Nome: "Uruguai Teste", Código: "UT" },
    erroObrigatorio: "Informe o nome.",
  },
  {
    nome: "Esportes",
    Pagina: Sports,
    botao: "Novo Esporte",
    save: "sport",
    registro: mockData.sports[0],
    textos: { Nome: "nome", Slug: "slug" },
    selects: {},
    preencher: { Nome: "Basquete Teste" },
    erroObrigatorio: "Informe o nome.",
  },
  {
    nome: "Ligas",
    Pagina: Leagues,
    botao: "Nova Liga",
    save: "league",
    registro: mockData.leagues[0],
    textos: { Nome: "nome", Slug: "slug", Escudo: "logo" },
    selects: { Esporte: ["sportId", "71"], País: ["countryId", "81"] },
    preencher: { Nome: "Liga Teste", Escudo: "https://exemplo.invalid/x.png" },
    erroObrigatorio: "Selecione um esporte.",
  },
  {
    nome: "Times",
    // Filtros e página ficam na URL: precisa de um Router
    Pagina: () => (
      <MemoryRouter>
        <Teams />
      </MemoryRouter>
    ),
    botao: "Novo Time",
    save: "team",
    registro: mockData.teams[0],
    textos: { Nome: "nome", Slug: "slug", Escudo: "logo" },
    selects: { Liga: ["leagueId", "91"], País: ["countryId", "81"] },
    preencher: { Nome: "Time Teste", Escudo: "https://exemplo.invalid/y.png" },
    erroObrigatorio: "Selecione uma liga.",
  },
  {
    nome: "Marcas",
    Pagina: Brands,
    botao: "Nova Marca",
    save: "brand",
    registro: mockData.brands[0],
    textos: { Nome: "nome", Slug: "slug", Logo: "logo" },
    selects: {},
    preencher: { Nome: "Marca Teste", Logo: "https://exemplo.invalid/z.png" },
    erroObrigatorio: "Informe o nome.",
  },
  {
    nome: "Categorias",
    Pagina: Categories,
    botao: "Nova Categoria",
    save: "category",
    registro: mockData.categories[0],
    textos: { Nome: "nome", Slug: "slug" },
    selects: {},
    preencher: { Nome: "Categoria Teste" },
    erroObrigatorio: "Informe o nome.",
  },
];

function preencherTudo(caso) {
  Object.entries(caso.preencher).forEach(([rotulo, valor]) => {
    userEvent.clear(campo(rotulo));
    userEvent.type(campo(rotulo), valor);
  });
  Object.entries(caso.selects).forEach(([rotulo, [, valor]]) => {
    userEvent.selectOptions(campo(rotulo), valor);
  });
}

function esperarLimpo(caso) {
  Object.keys(caso.textos).forEach((rotulo) => {
    expect(campo(rotulo)).toHaveValue("");
  });
  Object.keys(caso.selects).forEach((rotulo) => {
    expect(campo(rotulo)).toHaveValue("");
  });
}

function esperarRegistro(caso) {
  Object.entries(caso.textos).forEach(([rotulo, chave]) => {
    expect(campo(rotulo)).toHaveValue(caso.registro[chave] || "");
  });
  Object.entries(caso.selects).forEach(([rotulo, [chave]]) => {
    expect(campo(rotulo)).toHaveValue(String(caso.registro[chave]));
  });
}

describe.each(casos)("$nome — reset do modal", (caso) => {
  test("preencher e fechar sem salvar; reabrir começa limpo", () => {
    render(<caso.Pagina />);

    abrirNovo(caso.botao);
    preencherTudo(caso);
    expect(campo("Nome")).toHaveValue(caso.preencher.Nome);

    cancelar();
    expect(modalAberto()).toBe(false);

    abrirNovo(caso.botao);
    esperarLimpo(caso);
    expect(mockSaves[caso.save]).not.toHaveBeenCalled();
  });

  test("fechar pelo X também descarta o que foi digitado", () => {
    render(<caso.Pagina />);

    abrirNovo(caso.botao);
    preencherTudo(caso);
    userEvent.click(screen.getByRole("button", { name: "Fechar" }));

    abrirNovo(caso.botao);
    esperarLimpo(caso);
  });

  test("erros de validação são limpos ao fechar e reabrir", async () => {
    render(<caso.Pagina />);

    abrirNovo(caso.botao);
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText(caso.erroObrigatorio)).toBeInTheDocument();

    cancelar();
    abrirNovo(caso.botao);

    expect(screen.queryByText(caso.erroObrigatorio)).not.toBeInTheDocument();
  });

  test("abrir edição carrega somente os dados do registro selecionado", () => {
    render(<caso.Pagina />);

    // um novo cadastro abandonado antes não pode vazar para a edição
    abrirNovo(caso.botao);
    preencherTudo(caso);
    cancelar();

    abrirEdicao();
    esperarRegistro(caso);
  });

  test("alterar a edição, fechar e reabrir o mesmo registro volta aos dados salvos", () => {
    render(<caso.Pagina />);

    abrirEdicao();
    userEvent.clear(campo("Nome"));
    userEvent.type(campo("Nome"), "Alteração Descartada");
    cancelar();

    abrirEdicao();
    esperarRegistro(caso);
  });

  test("fechar edição e abrir novo cadastro não reaproveita valores", () => {
    render(<caso.Pagina />);

    abrirEdicao();
    esperarRegistro(caso);
    cancelar();

    abrirNovo(caso.botao);
    esperarLimpo(caso);
  });

  test("salvar com sucesso fecha o modal e o próximo cadastro começa limpo", async () => {
    render(<caso.Pagina />);

    abrirNovo(caso.botao);
    preencherTudo(caso);
    userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(mockSaves[caso.save]).toHaveBeenCalledTimes(1));
    expect(mockSaves[caso.save].mock.calls[0][0]).toMatchObject({
      nome: caso.preencher.Nome,
    });
    await waitFor(() => expect(modalAberto()).toBe(false));

    abrirNovo(caso.botao);
    esperarLimpo(caso);
  });

  test("edição aberta não perde o que está sendo digitado", () => {
    render(<caso.Pagina />);

    abrirEdicao();
    userEvent.clear(campo("Nome"));
    userEvent.type(campo("Nome"), "Em Edição");

    expect(campo("Nome")).toHaveValue("Em Edição");
    expect(campo("Slug")).toHaveValue(caso.registro.slug);
  });

  // No navegador, pressionar dentro e soltar no fundo gera o click no fundo
  // (ancestral comum); o jsdom não calcula isso, então o click é disparado
  // no alvo que o navegador usaria
  test("arrastar do campo para o fundo não fecha nem perde o preenchimento", () => {
    render(<caso.Pagina />);

    abrirNovo(caso.botao);
    preencherTudo(caso);

    const fundo = document.querySelector(".mantos-modal-overlay");
    fireEvent.mouseDown(campo("Nome"));
    fireEvent.mouseUp(fundo);
    fireEvent.click(fundo);

    expect(modalAberto()).toBe(true);
    expect(campo("Nome")).toHaveValue(caso.preencher.Nome);
    expect(mockSaves[caso.save]).not.toHaveBeenCalled();
  });

  test("clique de verdade no fundo continua fechando o modal", () => {
    render(<caso.Pagina />);

    abrirNovo(caso.botao);

    const fundo = document.querySelector(".mantos-modal-overlay");
    fireEvent.mouseDown(fundo);
    fireEvent.mouseUp(fundo);
    fireEvent.click(fundo);

    expect(modalAberto()).toBe(false);
  });
});
