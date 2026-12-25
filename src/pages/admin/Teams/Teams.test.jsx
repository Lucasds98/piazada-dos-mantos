import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Teams from "./index";
import * as api from "../../../api/teams";

// Dados fictícios. A API é simulada em memória com o mesmo contrato do
// GET /api/admin/teams ({ items, total, page, limit, totalPages }).
jest.mock("../../../api/teams", () => ({
  getAdminTeams: jest.fn(),
  createTeam: jest.fn(),
  updateTeam: jest.fn(),
  deleteTeam: jest.fn(),
}));

const mockLeagues = [
  { id: 100, nome: "Liga Fictícia A", sportId: 1, countryId: 10 },
  { id: 200, nome: "Liga Fictícia B", sportId: 1, countryId: 20 },
  { id: 300, nome: "Liga Fictícia C", sportId: 2, countryId: 10 },
];

jest.mock("../../../hooks/useLeague", () => () => ({ leagues: mockLeagues }));

jest.mock("../../../hooks/useCountries", () => () => ({
  countries: [
    { id: 10, nome: "País Fictício A" },
    { id: 20, nome: "País Fictício B" },
  ],
}));

jest.mock("../../../hooks/useSports", () => () => ({
  sports: [
    { id: 1, nome: "Esporte Fictício 1" },
    { id: 2, nome: "Esporte Fictício 2" },
  ],
}));

let db;

function criarTimes(qtd, leagueId = 100) {
  const league = mockLeagues.find((l) => l.id === leagueId);
  return Array.from({ length: qtd }, (_, i) => ({
    id: i + 1,
    nome: `Time ${String(i + 1).padStart(2, "0")}`,
    slug: `time-${i + 1}`,
    logo: "",
    leagueId,
    countryId: league.countryId,
    ativo: true,
  }));
}

function responder({ page, limit, search, countryId, sportId, leagueId }) {
  const itens = db
    .filter(
      (t) =>
        (!search || t.nome.toLowerCase().includes(search.toLowerCase())) &&
        (!countryId || String(t.countryId) === String(countryId)) &&
        (!leagueId || String(t.leagueId) === String(leagueId)) &&
        (!sportId ||
          String(mockLeagues.find((l) => l.id === t.leagueId).sportId) ===
            String(sportId))
    )
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.id - b.id);

  const comRelacoes = (t) => {
    const league = mockLeagues.find((l) => l.id === t.leagueId);
    return {
      ...t,
      league: { ...league, sport: { id: league.sportId, nome: "Esporte" } },
      country: { id: t.countryId, nome: `País ${t.countryId}` },
    };
  };

  return {
    items: itens.slice((page - 1) * limit, page * limit).map(comRelacoes),
    total: itens.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(itens.length / limit)),
  };
}

function Local() {
  const { search } = useLocation();
  return <span data-testid="url">{search}</span>;
}

function montar(url = "/admin/teams") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/admin/teams"
          element={
            <>
              <Teams />
              <Local />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

const url = () => screen.getByTestId("url").textContent;
const ultimaChamada = () => api.getAdminTeams.mock.calls.at(-1)[0];
const linhas = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
const filtro = (rotulo) => screen.getByLabelText(rotulo);

beforeEach(() => {
  db = criarTimes(23);
  jest.clearAllMocks();
  api.getAdminTeams.mockImplementation((params) =>
    Promise.resolve(responder(params))
  );
  api.createTeam.mockImplementation((payload) => {
    db.push({ ...payload, id: 999 });
    return Promise.resolve({ id: 999 });
  });
  api.updateTeam.mockImplementation((id, payload) => {
    db = db.map((t) => (t.id === id ? { ...t, ...payload } : t));
    return Promise.resolve({ id });
  });
  api.deleteTeam.mockImplementation((id) => {
    db = db.filter((t) => t.id !== id);
    return Promise.resolve({ id });
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("Times (admin) — listagem paginada no backend", () => {
  test("carregamento inicial: página 1 com 10, contador e página atual", async () => {
    montar();

    // Skeleton com a quantidade de linhas da página (10)
    expect(screen.getByRole("status")).toHaveTextContent("Carregando times...");
    expect(screen.getAllByTestId("entity-skeleton-row")).toHaveLength(10);
    expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();

    expect(
      await screen.findByText("Mostrando 1–10 de 23 times")
    ).toBeInTheDocument();
    expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();
    expect(linhas()[0]).toBe("Time 01");
    expect(linhas()).toHaveLength(10);
    expect(api.getAdminTeams).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      search: "",
      countryId: "",
      sportId: "",
      leagueId: "",
    });
  });

  test("próxima e anterior: muda a página, a URL e o contador", async () => {
    montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    userEvent.click(screen.getByRole("button", { name: "Próxima página" }));

    expect(
      await screen.findByText("Mostrando 11–20 de 23 times")
    ).toBeInTheDocument();
    expect(url()).toBe("?page=2");
    expect(linhas()[0]).toBe("Time 11");
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute(
      "aria-current",
      "page"
    );

    userEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    expect(
      await screen.findByText("Mostrando 21–23 de 23 times")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Próxima página" })
    ).toBeDisabled();

    userEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(
      await screen.findByText("Mostrando 11–20 de 23 times")
    ).toBeInTheDocument();
  });

  test.each([20, 50])(
    "%i por página: volta à página 1 e pede o novo limite",
    async (limite) => {
      montar("/admin/teams?page=2");
      await screen.findByText("Mostrando 11–20 de 23 times");

      userEvent.selectOptions(
        screen.getByRole("combobox", { name: /Por página/ }),
        String(limite)
      );

      expect(
        await screen.findByText(
          `Mostrando 1–${Math.min(limite, 23)} de 23 times`
        )
      ).toBeInTheDocument();
      expect(url()).toBe(`?limit=${limite}`);
      expect(ultimaChamada()).toMatchObject({ page: 1, limit: limite });
    }
  );

  test("lê página, limite e filtros da URL; valores inválidos viram o padrão", async () => {
    montar("/admin/teams?page=2&limit=20&countryId=10");
    await screen.findByText("Mostrando 21–23 de 23 times");
    expect(api.getAdminTeams).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 20, countryId: "10" })
    );
    expect(filtro("Filtrar por país")).toHaveValue("10");
  });

  test("parâmetros inválidos na URL não chegam ao backend", async () => {
    montar("/admin/teams?page=abc&limit=15&countryId=-3&leagueId=x");
    await screen.findByText("Mostrando 1–10 de 23 times");
    expect(api.getAdminTeams).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      search: "",
      countryId: "",
      sportId: "",
      leagueId: "",
    });
  });
});

describe("Times (admin) — busca com debounce e respostas atrasadas", () => {
  test("só busca depois da pausa, uma vez, e volta para a página 1", async () => {
    montar("/admin/teams?page=2");
    await screen.findByText("Mostrando 11–20 de 23 times");
    const chamadasAntes = api.getAdminTeams.mock.calls.length;

    jest.useFakeTimers();
    userEvent.type(screen.getByPlaceholderText("Pesquisar time..."), "time 0");

    act(() => {
      jest.advanceTimersByTime(399);
    });
    expect(api.getAdminTeams.mock.calls.length).toBe(chamadasAntes);

    act(() => {
      jest.advanceTimersByTime(1);
    });
    jest.useRealTimers();

    await screen.findByText("Mostrando 1–9 de 9 times");
    expect(api.getAdminTeams.mock.calls.length).toBe(chamadasAntes + 1);
    expect(ultimaChamada()).toMatchObject({ search: "time 0", page: 1 });
    expect(url()).toBe("?search=time+0");
  });

  test("resposta atrasada de uma busca antiga é descartada", async () => {
    let liberarAntiga;
    api.getAdminTeams.mockImplementation((params) => {
      if (params.search === "time 1") {
        return new Promise((resolve) => {
          liberarAntiga = () => resolve(responder(params));
        });
      }
      return Promise.resolve(responder(params));
    });

    montar("/admin/teams?search=time+1");
    await waitFor(() => expect(liberarAntiga).toBeDefined());

    // Nova busca responde primeiro
    const campo = screen.getByPlaceholderText("Pesquisar time...");
    userEvent.clear(campo);
    userEvent.type(campo, "time 2");
    expect(
      await screen.findByText("Mostrando 1–4 de 4 times", {}, { timeout: 2000 })
    ).toBeInTheDocument();

    // A antiga chega depois e não substitui a lista
    await act(async () => {
      liberarAntiga();
    });

    expect(screen.getByText("Mostrando 1–4 de 4 times")).toBeInTheDocument();
    expect(linhas()).toEqual(["Time 20", "Time 21", "Time 22", "Time 23"]);
  });
});

describe("Times (admin) — filtros combinados", () => {
  beforeEach(() => {
    db = [
      ...criarTimes(3, 100),
      ...criarTimes(2, 200).map((t) => ({
        ...t,
        id: t.id + 10,
        nome: `Outro ${t.id}`,
      })),
      ...criarTimes(2, 300).map((t) => ({
        ...t,
        id: t.id + 20,
        nome: `Quadra ${t.id}`,
      })),
    ];
  });

  test("país + esporte + liga + busca vão juntos ao backend e voltam à página 1", async () => {
    montar();
    await screen.findByText("Mostrando 1–7 de 7 times");

    userEvent.selectOptions(filtro("Filtrar por país"), "10");
    await screen.findByText("Mostrando 1–5 de 5 times");
    expect(url()).toBe("?countryId=10");

    userEvent.selectOptions(filtro("Filtrar por esporte"), "2");
    await screen.findByText("Mostrando 1–2 de 2 times");

    // Só sobra a liga do país A com o esporte 2
    const ligas = within(filtro("Filtrar por liga"))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(ligas).toEqual(["Todas as ligas", "Liga Fictícia C"]);

    userEvent.selectOptions(filtro("Filtrar por liga"), "300");
    userEvent.type(
      screen.getByPlaceholderText("Pesquisar time..."),
      "quadra 1"
    );

    expect(
      await screen.findByText("Mostrando 1–1 de 1 time", {}, { timeout: 2000 })
    ).toBeInTheDocument();
    expect(ultimaChamada()).toEqual({
      page: 1,
      limit: 10,
      search: "quadra 1",
      countryId: "10",
      sportId: "2",
      leagueId: "300",
    });
  });

  test("filtro altera a página para 1", async () => {
    db = criarTimes(23);
    montar("/admin/teams?page=3");
    await screen.findByText("Mostrando 21–23 de 23 times");

    userEvent.selectOptions(filtro("Filtrar por esporte"), "1");

    await waitFor(() => expect(url()).toBe("?sportId=1"));
    expect(ultimaChamada()).toMatchObject({ page: 1, sportId: "1" });
  });

  test("trocar o país limpa a liga que não pertence a ele", async () => {
    montar("/admin/teams?leagueId=100");
    await screen.findByText("Mostrando 1–3 de 3 times");

    userEvent.selectOptions(filtro("Filtrar por país"), "20");

    await waitFor(() => expect(url()).toBe("?countryId=20"));
    expect(filtro("Filtrar por liga")).toHaveValue("");
  });

  test("sem resultados com filtros: mensagem e 'Limpar filtros'", async () => {
    montar("/admin/teams?search=inexistente&countryId=20");

    expect(
      await screen.findByText("Nenhum time encontrado com esses filtros.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));

    expect(
      await screen.findByText("Mostrando 1–7 de 7 times")
    ).toBeInTheDocument();
    expect(url()).toBe("");
    expect(screen.getByPlaceholderText("Pesquisar time...")).toHaveValue("");
  });
});

describe("Times (admin) — estados vazio e erro", () => {
  test("nenhum time cadastrado", async () => {
    db = [];
    montar();
    expect(
      await screen.findByText("Nenhum time cadastrado.")
    ).toBeInTheDocument();
  });

  test("erro ao carregar: mensagem e 'Tentar novamente'", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    api.getAdminTeams.mockRejectedValueOnce(new Error("falha de rede"));

    montar();

    expect(
      await screen.findByText("Não foi possível carregar os times.")
    ).toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(
      await screen.findByText("Mostrando 1–10 de 23 times")
    ).toBeInTheDocument();
    console.error.mockRestore();
  });
});

describe("Times (admin) — cadastro, edição e exclusão", () => {
  test("cadastro: envia o payload e recarrega a página atual", async () => {
    montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    userEvent.click(screen.getByRole("button", { name: "Novo Time" }));
    const modal = within(document.querySelector(".mantos-modal"));
    userEvent.type(modal.getAllByRole("textbox")[0], "Aaa Novo");
    const selects = document.querySelectorAll(".mantos-modal select");
    userEvent.selectOptions(selects[0], "100");
    userEvent.selectOptions(selects[1], "10");
    userEvent.click(modal.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.createTeam).toHaveBeenCalledTimes(1));
    expect(api.createTeam.mock.calls[0][0]).toMatchObject({
      nome: "Aaa Novo",
      leagueId: 100,
      countryId: 10,
    });
    expect(
      await screen.findByText("Mostrando 1–10 de 24 times")
    ).toBeInTheDocument();
    expect(linhas()[0]).toBe("Aaa Novo");
    expect(document.querySelector(".mantos-modal")).toBeNull();
  });

  test("edição: atualiza o time da linha e recarrega", async () => {
    montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    userEvent.click(screen.getAllByTitle("Editar")[1]);
    const modal = within(document.querySelector(".mantos-modal"));
    const nome = modal.getAllByRole("textbox")[0];
    expect(nome).toHaveValue("Time 02");
    userEvent.clear(nome);
    userEvent.type(nome, "Time 02 Editado");
    userEvent.click(modal.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(api.updateTeam).toHaveBeenCalledTimes(1));
    expect(api.updateTeam.mock.calls[0][0]).toBe(2);
    expect(await screen.findByText("Time 02 Editado")).toBeInTheDocument();
  });

  test("exclusão comum: recarrega mantendo a página", async () => {
    montar("/admin/teams?page=2");
    await screen.findByText("Mostrando 11–20 de 23 times");

    userEvent.click(screen.getAllByTitle("Excluir")[0]);
    userEvent.click(
      within(document.querySelector(".mantos-modal")).getByRole("button", {
        name: "Excluir",
      })
    );

    await waitFor(() => expect(api.deleteTeam).toHaveBeenCalledWith(11));
    expect(
      await screen.findByText("Mostrando 11–20 de 22 times")
    ).toBeInTheDocument();
    expect(url()).toBe("?page=2");
  });

  test("exclusão que esvazia a última página volta para a anterior", async () => {
    db = criarTimes(21);
    montar("/admin/teams?page=3");
    await screen.findByText("Mostrando 21–21 de 21 times");

    userEvent.click(screen.getAllByTitle("Excluir")[0]);
    userEvent.click(
      within(document.querySelector(".mantos-modal")).getByRole("button", {
        name: "Excluir",
      })
    );

    expect(
      await screen.findByText("Mostrando 11–20 de 20 times")
    ).toBeInTheDocument();
    expect(url()).toBe("?page=2");
    expect(screen.getByText("Página 2 de 2")).toBeInTheDocument();
    expect(
      screen.queryByText("Nenhum time cadastrado.")
    ).not.toBeInTheDocument();
  });
});

// Próxima chamada da API fica pendente até liberar()
function segurarProximaResposta() {
  let liberar;
  api.getAdminTeams.mockImplementationOnce(
    (params) =>
      new Promise((resolve) => {
        liberar = () => resolve(responder(params));
      })
  );
  return () => act(async () => liberar());
}

const skeleton = () => screen.queryByRole("status");

describe("Times (admin) — skeleton em trocas de página e filtro", () => {
  test("trocar de página: skeleton no corpo; filtros, busca e contador continuam visíveis", async () => {
    montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    const liberar = segurarProximaResposta();
    userEvent.click(screen.getByRole("button", { name: "Próxima página" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Carregando times..."
    );
    expect(screen.getAllByTestId("entity-skeleton-row")).toHaveLength(10);
    expect(screen.queryByText("Time 01")).not.toBeInTheDocument();
    expect(filtro("Filtrar por país")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Pesquisar time...")
    ).toBeInTheDocument();
    expect(screen.getByText("Mostrando 11–20 de 23 times")).toBeInTheDocument();

    await liberar();

    expect(skeleton()).not.toBeInTheDocument();
    expect(linhas()[0]).toBe("Time 11");
  });

  test("alterar filtro: skeleton até a resposta, depois os dados filtrados", async () => {
    montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    const liberar = segurarProximaResposta();
    userEvent.selectOptions(filtro("Filtrar por país"), "20");

    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(filtro("Filtrar por país")).toHaveValue("20");

    await liberar();

    expect(skeleton()).not.toBeInTheDocument();
    expect(
      await screen.findByText("Nenhum time encontrado com esses filtros.")
    ).toBeInTheDocument();
  });

  test("20 por página: o skeleton acompanha a quantidade da página", async () => {
    montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    const liberar = segurarProximaResposta();
    userEvent.selectOptions(
      screen.getByRole("combobox", { name: /Por página/ }),
      "20"
    );

    await screen.findByRole("status");
    expect(screen.getAllByTestId("entity-skeleton-row")).toHaveLength(20);

    await liberar();
    expect(skeleton()).not.toBeInTheDocument();
  });

  test("após excluir (mesmos parâmetros): linhas esmaecidas, sem skeleton", async () => {
    const { container } = montar();
    await screen.findByText("Mostrando 1–10 de 23 times");

    const liberar = segurarProximaResposta();
    userEvent.click(screen.getAllByTitle("Excluir")[0]);
    userEvent.click(
      within(document.querySelector(".mantos-modal")).getByRole("button", {
        name: "Excluir",
      })
    );

    await waitFor(() =>
      expect(container.querySelector(".entity-table-wrapper")).toHaveAttribute(
        "aria-busy",
        "true"
      )
    );
    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.getByText("Time 02")).toBeInTheDocument();

    await liberar();

    expect(
      await screen.findByText("Mostrando 1–10 de 22 times")
    ).toBeInTheDocument();
    expect(
      container.querySelector(".entity-table-wrapper")
    ).not.toHaveAttribute("aria-busy");
  });

  test("vazio e erro não mostram skeleton", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    db = [];
    const { unmount } = montar();
    await screen.findByText("Nenhum time cadastrado.");
    expect(skeleton()).not.toBeInTheDocument();
    unmount();

    api.getAdminTeams.mockRejectedValueOnce(new Error("falha de rede"));
    montar();
    await screen.findByText("Não foi possível carregar os times.");
    expect(skeleton()).not.toBeInTheDocument();
    console.error.mockRestore();
  });
});
