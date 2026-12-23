import { StrictMode } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Favoritos from "./Favoritos";

import useFavorites from "../../hooks/useFavorites";
import { getProducts } from "../../api/products";
import {
  getStoreProducts,
  resetStoreProductsCache,
} from "../../api/storeProducts";

// Só a rede e os favoritos são simulados: o cache do catálogo
// (storeProducts), toProductCard, isPublicProduct e o ProductCard são reais
jest.mock("../../hooks/useFavorites", () => jest.fn());
jest.mock("../../api/products", () => ({ getProducts: jest.fn() }));

const team = {
  slug: "athletico",
  league: { slug: "brasileirao", country: { slug: "brasil" } },
};

function produto(id, nome, extra = {}) {
  return {
    id,
    nome,
    ativo: true,
    deletedAt: null,
    lancamento: false,
    folder: `camisa-${id}`,
    team,
    category: { id: 1, nome: "Camisas", slug: "camisas" },
    images: [{ id: id * 10, fileName: "frente.jpg", ordem: 1 }],
    variants: [],
    ...extra,
  };
}

const versao = (preco, url) => ({
  id: Math.random(),
  preco,
  images: url ? [{ url }] : [],
});

// Catálogo (GET /products): versões com preço e imagem
const P1 = produto(1, "Camisa Home 2025", {
  variants: [versao("149.99", "/uploads/p1-principal.webp"), versao("169.99")],
});
const P2 = produto(2, "Camisa Away 2025", {
  variants: [versao("159.90", "/uploads/p2.webp"), versao("159.90")],
});
// Sem imagem de versão: usa as imagens antigas (miniatura em thumbs/)
const P3 = produto(3, "Camisa Retrô", { variants: [versao("199.00")] });
const P4_INATIVO = produto(4, "Camisa Inativa", {
  ativo: false,
  variants: [versao("99.00", "/uploads/p4.webp")],
});

// Resposta de /favorites: produto sem versões (variants: [])
const favorito = (product) => ({
  id: product.id + 100,
  productId: product.id,
  createdAt: "2026-12-17T00:00:00.000Z",
  product: { ...product, variants: [] },
});

let favoritesState;
const reload = jest.fn();

function setFavorites(favorites, extra = {}) {
  favoritesState = {
    favorites,
    loading: false,
    error: null,
    reload,
    isFavorite: () => true,
    toggleFavorite: jest.fn(),
    ...extra,
  };
}

function Destino() {
  const { pathname } = useLocation();

  return <p>Destino: {pathname}</p>;
}

const arvore = (strict = false) => {
  const app = (
    <MemoryRouter initialEntries={["/favoritos"]}>
      <Routes>
        <Route path="/favoritos" element={<Favoritos />} />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>
  );

  return strict ? <StrictMode>{app}</StrictMode> : app;
};

const renderFavoritos = (strict) => render(arvore(strict));

const card = (nome) =>
  screen.getByRole("heading", { name: nome }).closest("article"); // eslint-disable-line testing-library/no-node-access

const imagemDe = (nome) => screen.getByRole("img", { name: nome });

beforeEach(() => {
  jest.clearAllMocks();
  resetStoreProductsCache();
  useFavorites.mockImplementation(() => favoritesState);
  getProducts.mockResolvedValue([P1, P2, P3, P4_INATIVO]);
  setFavorites([favorito(P1), favorito(P2), favorito(P3)]);
});

describe("dados do catálogo", () => {
  test("mostra o menor preço com 'A partir de' quando as versões diferem", async () => {
    renderFavoritos();

    const p1 = await screen.findByRole("heading", { name: P1.nome });

    expect(p1).toBeInTheDocument();
    expect(within(card(P1.nome)).getByText("A partir de")).toBeInTheDocument();
    expect(within(card(P1.nome)).getByText("R$ 149,99")).toBeInTheDocument();
  });

  test("preço único não mostra 'A partir de'", async () => {
    renderFavoritos();

    await screen.findByRole("heading", { name: P2.nome });

    expect(within(card(P2.nome)).getByText("R$ 159,90")).toBeInTheDocument();
    expect(
      within(card(P2.nome)).queryByText("A partir de")
    ).not.toBeInTheDocument();
  });

  test("usa a imagem principal da versão", async () => {
    renderFavoritos();

    await screen.findByRole("heading", { name: P1.nome });

    expect(imagemDe(P1.nome)).toHaveAttribute(
      "src",
      "/uploads/p1-principal.webp"
    );
  });

  test("sem imagem de versão, usa as imagens antigas (miniatura)", async () => {
    renderFavoritos();

    await screen.findByRole("heading", { name: P3.nome });

    expect(imagemDe(P3.nome)).toHaveAttribute(
      "src",
      "/images/brasil/brasileirao/athletico/camisa-3/thumbs/frente.webp"
    );
    expect(within(card(P3.nome)).getByText("R$ 199,00")).toBeInTheDocument();
  });

  test("produto inativo fica oculto (e fora da contagem)", async () => {
    setFavorites([favorito(P1), favorito(P4_INATIVO)]);

    renderFavoritos();

    await screen.findByRole("heading", { name: P1.nome });

    expect(
      screen.queryByRole("heading", { name: P4_INATIVO.nome })
    ).not.toBeInTheDocument();
    expect(screen.getByText("1 produto salvo")).toBeInTheDocument();
  });

  test("produto fora do catálogo usa os dados do favorito, sem preço", async () => {
    const P5 = produto(5, "Camisa Fora do Catálogo");

    setFavorites([favorito(P1), favorito(P5)]);

    renderFavoritos();

    await screen.findByRole("heading", { name: P5.nome });

    expect(within(card(P5.nome)).queryByText(/R\$/)).not.toBeInTheDocument();
    expect(imagemDe(P5.nome)).toHaveAttribute(
      "src",
      "/images/brasil/brasileirao/athletico/camisa-5/thumbs/frente.webp"
    );
    expect(screen.getByText("2 produtos salvos")).toBeInTheDocument();
  });
});

describe("produto público: favorito e catálogo precisam concordar", () => {
  const naoPublico = [
    ["catálogo inativo, favorito ativo", "catalogo", { ativo: false }],
    [
      "catálogo excluído, favorito ativo",
      "catalogo",
      { deletedAt: "2026-12-01" },
    ],
    ["favorito inativo, catálogo ativo", "favorito", { ativo: false }],
    [
      "favorito excluído, catálogo ativo",
      "favorito",
      { deletedAt: "2026-12-01" },
    ],
  ];

  test.each(naoPublico)("%s: oculta", async (_, fonte, mudanca) => {
    const fav = favorito(P2);

    if (fonte === "favorito") Object.assign(fav.product, mudanca);

    getProducts.mockResolvedValue([
      P1,
      fonte === "catalogo" ? { ...P2, ...mudanca } : P2,
    ]);
    setFavorites([favorito(P1), fav]);

    renderFavoritos();

    await screen.findByRole("heading", { name: P1.nome });

    expect(
      screen.queryByRole("heading", { name: P2.nome })
    ).not.toBeInTheDocument();
    expect(screen.getByText("1 produto salvo")).toBeInTheDocument();
  });

  test("ambos ativos: exibe, com os dados do catálogo", async () => {
    setFavorites([favorito(P2)]);

    renderFavoritos();

    await screen.findByRole("heading", { name: P2.nome });

    expect(within(card(P2.nome)).getByText("R$ 159,90")).toBeInTheDocument();
    expect(screen.getByText("1 produto salvo")).toBeInTheDocument();
  });

  test("fora do catálogo: decide pelo favorito", async () => {
    const P5 = produto(5, "Camisa Fora do Catálogo");
    const P6 = produto(6, "Camisa Fora e Inativa", { ativo: false });

    setFavorites([favorito(P5), favorito(P6)]);

    renderFavoritos();

    await screen.findByRole("heading", { name: P5.nome });

    expect(
      screen.queryByRole("heading", { name: P6.nome })
    ).not.toBeInTheDocument();
    expect(screen.getByText("1 produto salvo")).toBeInTheDocument();
  });
});

// Recarga forçada feita por outra parte da loja (ex.: "Tentar novamente" de
// uma listagem): a página recarrega em silêncio pelo useStoreCatalogSync
describe("atualização silenciosa do catálogo", () => {
  async function recargaForcadaEmOutraSecao() {
    await act(async () => {
      await getStoreProducts({ force: true });
    });
  }

  test("sucesso: os cards passam a usar o catálogo novo", async () => {
    renderFavoritos();

    await screen.findByText("R$ 159,90");

    getProducts.mockResolvedValueOnce([
      P1,
      { ...P2, variants: [versao("139.90", "/uploads/p2.webp")] },
      P3,
    ]);
    await recargaForcadaEmOutraSecao();

    expect(within(card(P2.nome)).getByText("R$ 139,90")).toBeInTheDocument();
    expect(getProducts).toHaveBeenCalledTimes(2);
  });

  describe("com falha", () => {
    beforeEach(() => {
      jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      console.error.mockRestore();
    });

    test("durante o loading: sai do esqueleto e mostra os favoritos", async () => {
      let responderInicial;

      // 1ª consulta (carga inicial) fica pendente; a recarga forçada devolve
      // uma resposta inválida, e a carga silenciosa falha
      getProducts
        .mockReturnValueOnce(
          new Promise((resolve) => {
            responderInicial = resolve;
          })
        )
        .mockResolvedValueOnce(null);

      renderFavoritos();

      expect(screen.queryByRole("article")).not.toBeInTheDocument();

      await recargaForcadaEmOutraSecao();

      expect(
        await screen.findByRole("heading", { name: P1.nome })
      ).toBeInTheDocument();
      expect(screen.getByText("3 produtos salvos")).toBeInTheDocument();
      expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();

      // A resposta atrasada da carga inicial é descartada (já superada)
      await act(async () => {
        responderInicial([P1, P2, P3]);
      });

      expect(screen.getByText("3 produtos salvos")).toBeInTheDocument();
    });

    test("com catálogo anterior: preserva os dados anteriores", async () => {
      renderFavoritos();

      await screen.findByText("R$ 159,90");

      getProducts.mockResolvedValueOnce(null);
      await recargaForcadaEmOutraSecao();

      expect(console.error).toHaveBeenCalled();
      expect(within(card(P1.nome)).getByText("R$ 149,99")).toBeInTheDocument();
      expect(within(card(P2.nome)).getByText("R$ 159,90")).toBeInTheDocument();
      expect(screen.getByText("3 produtos salvos")).toBeInTheDocument();
    });
  });
});

describe("falha no catálogo", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    getProducts.mockRejectedValue(new Error("Network Error"));
  });

  afterEach(() => {
    console.error.mockRestore();
  });

  test("mostra os favoritos com os dados do favorito, sem quebrar", async () => {
    renderFavoritos();

    expect(
      await screen.findByRole("heading", { name: P1.nome })
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: P2.nome })).toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    expect(screen.getByText("3 produtos salvos")).toBeInTheDocument();
  });

  test("produto inativo no próprio favorito continua oculto", async () => {
    setFavorites([favorito(P1), favorito(P4_INATIVO)]);

    renderFavoritos();

    await screen.findByRole("heading", { name: P1.nome });

    expect(
      screen.queryByRole("heading", { name: P4_INATIVO.nome })
    ).not.toBeInTheDocument();
  });
});

test("item otimista (sem produto) não aparece", async () => {
  setFavorites([
    { id: null, productId: 9, createdAt: null, product: null },
    favorito(P1),
  ]);

  renderFavoritos();

  await screen.findByRole("heading", { name: P1.nome });

  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByText("1 produto salvo")).toBeInTheDocument();
});

describe("estados da página", () => {
  test("carregando favoritos: mostra o esqueleto (mesmo com o catálogo pronto)", async () => {
    setFavorites([], { loading: true });

    renderFavoritos();

    // O catálogo termina de carregar; os favoritos ainda não
    await waitFor(() => expect(getProducts).toHaveBeenCalledTimes(1));
    await act(async () => {
      await getProducts.mock.results[0].value;
    });

    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Você ainda não tem produtos favoritos.")
    ).not.toBeInTheDocument();
  });

  test("espera o catálogo antes de mostrar os cards (sem preço 'aparecendo')", async () => {
    let responder;

    getProducts.mockReturnValue(
      new Promise((resolve) => {
        responder = resolve;
      })
    );

    renderFavoritos();

    expect(screen.queryByRole("article")).not.toBeInTheDocument();

    responder([P1, P2, P3]);

    expect(
      await screen.findByRole("heading", { name: P1.nome })
    ).toBeInTheDocument();
    expect(within(card(P1.nome)).getByText("R$ 149,99")).toBeInTheDocument();
  });

  test("erro nos favoritos: mensagem e 'Tentar novamente'", async () => {
    setFavorites([], { error: new Error("falhou") });

    renderFavoritos();

    expect(
      screen.getByText("Não foi possível carregar seus favoritos.")
    ).toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(reload).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(getProducts).toHaveBeenCalledTimes(1));
  });

  test("lista vazia: mensagem e 'Explorar camisas' leva ao início", async () => {
    setFavorites([]);

    renderFavoritos();

    expect(
      screen.getByText("Você ainda não tem produtos favoritos.")
    ).toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Explorar camisas" }));

    expect(screen.getByText("Destino: /")).toBeInTheDocument();
  });

  test("só inativos: mostra a lista vazia", async () => {
    setFavorites([favorito(P4_INATIVO)]);

    renderFavoritos();

    expect(
      await screen.findByText("Você ainda não tem produtos favoritos.")
    ).toBeInTheDocument();
  });
});

test("clique no card abre a página do produto", async () => {
  renderFavoritos();

  await screen.findByRole("heading", { name: P2.nome });

  userEvent.click(screen.getByRole("heading", { name: P2.nome }));

  expect(screen.getByText("Destino: /produto/2")).toBeInTheDocument();
});

test("remoção otimista tira o card sem nova consulta ao catálogo", async () => {
  const { rerender } = renderFavoritos();

  await screen.findByRole("heading", { name: P1.nome });

  setFavorites([favorito(P2), favorito(P3)]);
  rerender(arvore());

  expect(
    screen.queryByRole("heading", { name: P1.nome })
  ).not.toBeInTheDocument();
  expect(screen.getByText("2 produtos salvos")).toBeInTheDocument();
  expect(getProducts).toHaveBeenCalledTimes(1);
});

describe("chamada única ao catálogo", () => {
  test("uma requisição só, mesmo com vários cards e re-renderizações", async () => {
    const { rerender } = renderFavoritos();

    await screen.findByRole("heading", { name: P1.nome });

    setFavorites([favorito(P1)]);
    rerender(arvore());
    setFavorites([favorito(P1), favorito(P2), favorito(P3)]);
    rerender(arvore());

    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(getProducts).toHaveBeenCalledTimes(1);
  });

  test("uma requisição só também no StrictMode", async () => {
    renderFavoritos(true);

    await screen.findByRole("heading", { name: P1.nome });

    expect(getProducts).toHaveBeenCalledTimes(1);
  });

  test("aproveita o catálogo já em cache (nenhuma requisição nova)", async () => {
    const { unmount } = renderFavoritos();

    await screen.findByRole("heading", { name: P1.nome });
    unmount();

    renderFavoritos();

    expect(
      await screen.findByRole("heading", { name: P1.nome })
    ).toBeInTheDocument();
    expect(getProducts).toHaveBeenCalledTimes(1);
  });
});
