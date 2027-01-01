import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import ProductVariants from "./ProductVariants";
import { getVariants } from "../../../../../api/productVariants";
import { getSizes } from "../../../../../api/sizes";
import useSizes from "../../../../../hooks/useSizes";
import useProductVariants from "../../../../../hooks/product/useProductVariants";

// Sem API real: versões e catálogo de tamanhos controlados pelo teste
jest.mock("../../../../../api/productVariants", () => ({
  getVariants: jest.fn(),
}));
jest.mock("../../../../../api/sizes", () => ({ getSizes: jest.fn() }));

// O cartão completo (formulário, galeria) não interessa aqui; ele mostra a
// versão e o VariantSizes REAL com as props que o ProductVariants repassa
jest.mock("./VariantCard", () => {
  const VariantSizes = jest.requireActual("./VariantSizes").default;

  return function CartaoSimulado({ variant, first, sizes, sizesStatus, api }) {
    return (
      <div data-testid="variant-card" data-first={first ? "sim" : "nao"}>
        <span>{variant ? variant.nome : "Primeira versão"}</span>

        {variant && (
          <VariantSizes
            variant={variant}
            sizes={sizes}
            sizesStatus={sizesStatus}
            api={api}
          />
        )}
      </div>
    );
  };
});

const PRODUTO = { id: 5, nome: "Produto Fictício", images: [] };

function versao(id, nome) {
  return {
    id,
    nome,
    ordem: id,
    modelo: "TORCEDOR",
    manga: "SHORT",
    ativo: true,
    prazoDias: 0,
    sizes: [],
  };
}

const TAMANHOS = [
  { id: 1, nome: "P", ordem: 1, ativo: true },
  { id: 2, nome: "M", ordem: 2, ativo: true },
];

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const cartoes = () => screen.queryAllByTestId("variant-card");

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getSizes.mockResolvedValue(TAMANHOS);
});

afterEach(() => {
  console.error.mockRestore();
});

describe("Versões do produto — carregamento, vazio e erro", () => {
  test("carregando: skeleton dos cartões; não mostra a 'primeira versão' antes da resposta", async () => {
    const resposta = adiado();
    getVariants.mockReturnValueOnce(resposta.promise);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    expect(
      screen.getByText("Carregando versões do produto...")
    ).toBeInTheDocument();
    expect(cartoes()).toHaveLength(0);
    expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();

    await act(async () => {
      resposta.resolve([versao(1, "Versão A"), versao(2, "Versão B")]);
    });

    expect(
      screen.queryByText("Carregando versões do produto...")
    ).not.toBeInTheDocument();
    expect(cartoes().map((c) => c.firstChild.textContent)).toEqual([
      "Versão A",
      "Versão B",
    ]);
  });

  test("sem versões: mostra o cartão de primeira versão (vazio, não carregando)", async () => {
    getVariants.mockResolvedValueOnce([]);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    const [primeiro] = await screen.findAllByTestId("variant-card");
    expect(primeiro).toHaveAttribute("data-first", "sim");
    expect(
      screen.queryByText("Carregando versões do produto...")
    ).not.toBeInTheDocument();
  });

  test("falha: mensagem e 'Tentar novamente'; não oferece criar a 'primeira versão'", async () => {
    getVariants
      .mockRejectedValueOnce(new Error("falha de rede"))
      .mockResolvedValueOnce([versao(1, "Versão A")]);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    expect(
      await screen.findByText(
        "Não foi possível carregar as versões do produto."
      )
    ).toBeInTheDocument();
    expect(cartoes()).toHaveLength(0);

    userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByText("Versão A")).toBeInTheDocument();
    expect(getVariants).toHaveBeenCalledTimes(2);
  });

  test("um único pedido do catálogo de tamanhos para todas as versões", async () => {
    getVariants.mockResolvedValueOnce([
      versao(1, "Versão A"),
      versao(2, "Versão B"),
    ]);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    await screen.findByText("Versão B");
    expect(getSizes).toHaveBeenCalledTimes(1);
  });
});

describe("Tamanhos da versão — carregamento, vazio e erro", () => {
  test("carregando o catálogo: skeleton; lista vazia → 'Nenhum tamanho cadastrado' (não fica carregando)", async () => {
    const catalogo = adiado();
    getSizes.mockReturnValueOnce(catalogo.promise);
    getVariants.mockResolvedValueOnce([versao(1, "Versão A")]);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    const cartao = (await screen.findAllByTestId("variant-card"))[0];
    expect(within(cartao).getByRole("status")).toHaveTextContent(
      "Carregando tamanhos..."
    );

    await act(async () => {
      catalogo.resolve([]);
    });

    expect(
      within(cartao).getByText("Nenhum tamanho cadastrado.")
    ).toBeInTheDocument();
    expect(within(cartao).queryByRole("status")).not.toBeInTheDocument();
    expect(
      within(cartao).queryByText("Carregando tamanhos...")
    ).not.toBeInTheDocument();
  });

  test("falha no catálogo: mensagem e 'Tentar novamente' busca de novo", async () => {
    getSizes
      .mockRejectedValueOnce(new Error("falha de rede"))
      .mockResolvedValueOnce(TAMANHOS);
    getVariants.mockResolvedValueOnce([versao(1, "Versão A")]);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Não foi possível carregar os tamanhos.");
    expect(
      screen.queryByText("Nenhum tamanho cadastrado.")
    ).not.toBeInTheDocument();

    userEvent.click(
      within(alerta).getByRole("button", { name: "Tentar novamente" })
    );

    expect(
      await screen.findByRole("checkbox", { name: "P" })
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "M" })).toBeInTheDocument();
    expect(getSizes).toHaveBeenCalledTimes(2);
  });

  test("com tamanhos: conteúdo real (checkboxes), sem skeleton", async () => {
    getVariants.mockResolvedValueOnce([versao(1, "Versão A")]);

    render(<ProductVariants product={PRODUTO} />, { wrapper: MemoryRouter });

    expect(
      await screen.findByRole("checkbox", { name: "P" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Nenhum tamanho cadastrado.")
    ).not.toBeInTheDocument();
  });
});

// O render do Testing Library já roda os efeitos; aqui se lê o 1º render,
// que é o que o navegador pinta antes de a requisição começar
describe.each([
  ["useSizes", () => useSizes()],
  ["useProductVariants", () => useProductVariants(5)],
])("%s", (_nome, usarHook) => {
  test("1º render já está carregando e sem erro", async () => {
    getVariants.mockResolvedValue([]);
    const renders = [];

    function Sonda() {
      const { loading, error } = usarHook();
      renders.push({ loading, error });
      return null;
    }

    render(<Sonda />);

    expect(renders[0]).toEqual({ loading: true, error: null });
    await waitFor(() => expect(renders.at(-1).loading).toBe(false));
  });
});

test("useProductVariants sem produto (cadastro novo) não fica carregando", () => {
  const renders = [];

  function Sonda() {
    renders.push(useProductVariants(undefined).loading);
    return null;
  }

  render(<Sonda />);

  expect(renders.every((loading) => loading === false)).toBe(true);
  expect(getVariants).not.toHaveBeenCalled();
});
