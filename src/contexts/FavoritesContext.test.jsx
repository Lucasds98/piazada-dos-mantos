import { StrictMode, useState } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BrowserRouter,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { FavoritesProvider } from "./FavoritesContext";
import useFavorites from "../hooks/useFavorites";

import * as favoritesApi from "../api/favorites";
import { useAuthContext } from "./AuthContext";

jest.mock("./AuthContext", () => ({ useAuthContext: jest.fn() }));
jest.mock("../api/favorites", () => ({
  getFavorites: jest.fn(),
  addFavorite: jest.fn(),
  removeFavorite: jest.fn(),
}));

const TITULO = "Entre para salvar seus favoritos.";
const ORIGEM = "/buscar?q=retro";

const VISITANTE = { user: null, isAuthenticated: false, loading: false };
const LOGADO = { user: { id: 265 }, isAuthenticated: true, loading: false };

// Sessão atual devolvida pelo AuthContext simulado (mudável no teste)
let auth = VISITANTE;

// Página com um coração, como um card da busca, e controles de navegação
function Pagina() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toggleFavorite, isFavorite } = useFavorites();
  const [renders, setRenders] = useState(0);

  return (
    <>
      <p>
        Página atual: {location.pathname}
        {location.search}
      </p>
      <button type="button" onClick={() => toggleFavorite(92)}>
        {isFavorite(92) ? "Remover favorito" : "Favoritar"}
      </button>
      <button type="button" onClick={() => navigate("/produto/7")}>
        Ir para o produto
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        Voltar
      </button>
      <button type="button" onClick={() => navigate(1)}>
        Avançar
      </button>
      <button type="button" onClick={() => setRenders((n) => n + 1)}>
        Re-renderizar ({renders})
      </button>
    </>
  );
}

// Destinos de autenticação mostram a origem recebida
function Destino({ nome }) {
  const from = useLocation().state?.from;

  return (
    <p>
      {nome} com origem: {from ? `${from.pathname}${from.search}` : "nenhuma"}
    </p>
  );
}

const rotas = (
  <Routes>
    <Route path="/login" element={<Destino nome="Login" />} />
    <Route path="/register" element={<Destino nome="Cadastro" />} />
    <Route path="*" element={<Pagina />} />
  </Routes>
);

function arvore({ entries = [ORIGEM], strict = false } = {}) {
  const app = (
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <FavoritesProvider>{rotas}</FavoritesProvider>
    </MemoryRouter>
  );

  return strict ? <StrictMode>{app}</StrictMode> : app;
}

const renderProvider = (opcoes) => render(arvore(opcoes));

const botao = (name) => screen.getByRole("button", { name });
const abrirAviso = () => userEvent.click(botao("Favoritar"));
const dialogo = () => screen.queryByRole("dialog", { name: TITULO });
const paginaAtual = (url) => screen.getByText(`Página atual: ${url}`);

beforeEach(() => {
  jest.clearAllMocks();
  auth = VISITANTE;
  useAuthContext.mockImplementation(() => auth);
});

describe("visitante", () => {
  test("clicar no coração abre o aviso, sem navegar e sem chamar a API", () => {
    renderProvider();

    abrirAviso();

    expect(dialogo()).toBeInTheDocument();
    expect(paginaAtual(ORIGEM)).toBeInTheDocument();
    expect(favoritesApi.getFavorites).not.toHaveBeenCalled();
    expect(favoritesApi.addFavorite).not.toHaveBeenCalled();
    expect(favoritesApi.removeFavorite).not.toHaveBeenCalled();
  });

  test("Agora não fecha e mantém a mesma URL (com a busca)", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Agora não"));

    expect(dialogo()).not.toBeInTheDocument();
    expect(paginaAtual(ORIGEM)).toBeInTheDocument();
    expect(botao("Favoritar")).toHaveFocus();
  });

  test("Escape fecha e mantém a mesma URL", () => {
    renderProvider();

    abrirAviso();
    userEvent.keyboard("{Escape}");

    expect(dialogo()).not.toBeInTheDocument();
    expect(paginaAtual(ORIGEM)).toBeInTheDocument();
  });

  test("Entrar leva ao login com a origem", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Entrar"));

    expect(screen.getByText(`Login com origem: ${ORIGEM}`)).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();
  });

  test("Criar conta leva ao cadastro com a origem", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Criar conta"));

    expect(
      screen.getByText(`Cadastro com origem: ${ORIGEM}`)
    ).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();
  });

  test("nada é favoritado sozinho", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Entrar"));

    expect(favoritesApi.addFavorite).not.toHaveBeenCalled();
  });
});

describe("aviso fecha quando a página muda", () => {
  test("navegação para outra rota fecha", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Ir para o produto"));

    expect(paginaAtual("/produto/7")).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();
  });

  test("voltar e avançar (navigate -1/+1) fecham", () => {
    renderProvider({ entries: ["/categoria/camisas", ORIGEM] });

    abrirAviso();
    userEvent.click(botao("Voltar"));

    expect(paginaAtual("/categoria/camisas")).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();

    abrirAviso();
    userEvent.click(botao("Avançar"));

    expect(paginaAtual(ORIGEM)).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();
  });

  // Voltar/avançar reais do navegador (popstate) com BrowserRouter
  async function voltarEAvancar(anterior, atual) {
    abrirAviso();
    expect(dialogo()).toBeInTheDocument();

    act(() => window.history.back());

    expect(
      await screen.findByText(`Página atual: ${anterior}`)
    ).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();

    abrirAviso();
    expect(dialogo()).toBeInTheDocument();

    act(() => window.history.forward());

    expect(
      await screen.findByText(`Página atual: ${atual}`)
    ).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();
  }

  function renderNoNavegador() {
    render(
      <BrowserRouter>
        <FavoritesProvider>{rotas}</FavoritesProvider>
      </BrowserRouter>
    );
  }

  test("history.back()/forward() fecham (entradas criadas pela loja)", async () => {
    window.history.replaceState(null, "", ORIGEM);
    renderNoNavegador();

    userEvent.click(botao("Ir para o produto"));
    expect(paginaAtual("/produto/7")).toBeInTheDocument();

    await voltarEAvancar(ORIGEM, "/produto/7");
  });

  test("history.back()/forward() fecham (entradas sem key do Router)", async () => {
    window.history.replaceState(null, "", "/categoria/camisas");
    window.history.pushState(null, "", ORIGEM);
    renderNoNavegador();

    await voltarEAvancar("/categoria/camisas", ORIGEM);
  });

  test("voltar para a página onde foi aberto não reabre o aviso", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Ir para o produto"));
    userEvent.click(botao("Voltar"));

    expect(paginaAtual(ORIGEM)).toBeInTheDocument();
    expect(dialogo()).not.toBeInTheDocument();
  });

  test("depois de mudar de página, a origem é a nova (nunca a antiga)", () => {
    renderProvider();

    abrirAviso();
    userEvent.click(botao("Ir para o produto"));

    abrirAviso();
    userEvent.click(botao("Entrar"));

    expect(
      screen.getByText("Login com origem: /produto/7")
    ).toBeInTheDocument();
  });

  test("re-renderização sem navegação não fecha", () => {
    const { rerender } = renderProvider();

    abrirAviso();
    userEvent.click(botao("Re-renderizar (0)"));
    rerender(arvore());

    expect(botao("Re-renderizar (1)")).toBeInTheDocument();
    expect(dialogo()).toBeInTheDocument();
  });

  test("funciona no StrictMode", () => {
    renderProvider({ strict: true });

    abrirAviso();
    expect(dialogo()).toBeInTheDocument();
    expect(botao("Entrar")).toHaveFocus();

    userEvent.click(botao("Ir para o produto"));

    expect(dialogo()).not.toBeInTheDocument();

    abrirAviso();
    userEvent.click(botao("Criar conta"));

    expect(
      screen.getByText("Cadastro com origem: /produto/7")
    ).toBeInTheDocument();
  });
});

test("autenticar na mesma aba com o aviso aberto fecha o aviso", async () => {
  favoritesApi.getFavorites.mockResolvedValue([]);

  const { rerender } = renderProvider();

  abrirAviso();
  expect(dialogo()).toBeInTheDocument();

  auth = LOGADO;
  rerender(arvore());

  expect(dialogo()).not.toBeInTheDocument();
  expect(paginaAtual(ORIGEM)).toBeInTheDocument();
  await waitFor(() => expect(favoritesApi.getFavorites).toHaveBeenCalled());
});

describe("usuário autenticado", () => {
  beforeEach(() => {
    auth = LOGADO;
    favoritesApi.getFavorites.mockResolvedValue([]);
    favoritesApi.addFavorite.mockResolvedValue({
      created: true,
      favorite: { id: 1, productId: 92, createdAt: null, product: null },
    });
  });

  test("coração favorita pela API, sem aviso", async () => {
    renderProvider();

    await waitFor(() => expect(favoritesApi.getFavorites).toHaveBeenCalled());

    userEvent.click(botao("Favoritar"));

    expect(dialogo()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(favoritesApi.addFavorite).toHaveBeenCalledWith(92)
    );
    expect(
      await screen.findByRole("button", { name: "Remover favorito" })
    ).toBeInTheDocument();
    expect(paginaAtual(ORIGEM)).toBeInTheDocument();
  });
});
