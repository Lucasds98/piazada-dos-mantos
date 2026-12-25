import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Stock from "./index";
import { createStockMovement, getStock } from "../../../api/stock";
import { getSizes } from "../../../api/sizes";

// Sem API real: dados fictícios no formato do GET /api/stock
jest.mock("../../../api/stock", () => ({
  getStock: jest.fn(),
  getStockMovements: jest.fn(),
  createStockMovement: jest.fn(),
}));
jest.mock("../../../api/sizes", () => ({ getSizes: jest.fn() }));
jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const TAMANHOS = [
  { id: 1, nome: "P", ordem: 1, ativo: true },
  { id: 2, nome: "M", ordem: 2, ativo: true },
];

function item(id, nomeProduto, quantidade = 5) {
  return {
    variantSizeId: id,
    produto: { id, nome: nomeProduto },
    variante: { id, nome: "Torcedor · Manga curta", ativo: true },
    tamanho: { id: 1, nome: "P" },
    sku: `SKU-${id}`,
    quantidade,
    reservado: 0,
    disponivel: quantidade,
    aceitaEncomenda: false,
    modo: "PRONTA_ENTREGA",
  };
}

const LISTA = [item(1, "Camisa Fictícia A"), item(2, "Camisa Fictícia B")];

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const montar = () =>
  render(
    <MemoryRouter>
      <Stock />
    </MemoryRouter>
  );

const skeleton = () => screen.queryByText("Carregando estoque...");

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getSizes.mockResolvedValue(TAMANHOS);
  getStock.mockResolvedValue({ items: LISTA, total: LISTA.length });
});

afterEach(() => {
  console.error.mockRestore();
});

describe("Estoque (admin) — skeleton e atualização", () => {
  test("1º carregamento: mesmo skeleton (4 barras), agora com role=status", async () => {
    const resposta = adiado();
    getStock.mockReturnValueOnce(resposta.promise);

    montar();

    const regiao = screen.getByRole("status");
    expect(regiao).toHaveTextContent("Carregando estoque...");
    expect(regiao).toHaveClass("admin-stock-skeleton");
    expect(regiao.querySelectorAll(".mantos-skeleton")).toHaveLength(4);

    await act(async () => {
      resposta.resolve({ items: LISTA, total: 2 });
    });

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.getByText("Camisa Fictícia A")).toBeInTheDocument();
    expect(screen.getByText("2 tamanhos")).toBeInTheDocument();
  });

  test("alterar filtro: skeleton no lugar da tabela; filtros e total continuam visíveis", async () => {
    montar();
    await screen.findByText("Camisa Fictícia A");

    const resposta = adiado();
    getStock.mockReturnValueOnce(resposta.promise);
    userEvent.selectOptions(screen.getByLabelText("Filtrar por tamanho"), "2");

    expect(
      await screen.findByText("Carregando estoque...")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Filtrar por tamanho")).toHaveValue("2");
    // O total anterior não some; "atualizando" só complementa
    expect(
      screen.getByText(/2 tamanhos · Atualizando\.\.\./)
    ).toBeInTheDocument();

    await act(async () => {
      resposta.resolve({ items: [LISTA[1]], total: 1 });
    });

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.getByText("1 tamanho")).toBeInTheDocument();
  });

  test("após uma movimentação (mesmos filtros): tabela esmaecida, sem skeleton", async () => {
    createStockMovement.mockResolvedValue({ movimentacao: { id: 1 } });
    const { container } = montar();
    await screen.findByText("Camisa Fictícia A");

    const recarga = adiado();
    getStock.mockReturnValueOnce(recarga.promise);

    userEvent.click(
      screen.getByRole("button", { name: "Movimentar Camisa Fictícia A P" })
    );
    const modal = within(document.querySelector(".mantos-modal"));
    userEvent.type(modal.getByLabelText("Quantidade a adicionar"), "3");
    userEvent.click(modal.getByRole("button", { name: /Confirmar/ }));

    await waitFor(() =>
      expect(
        container.querySelector(".admin-stock-resultado--carregando")
      ).toBeInTheDocument()
    );
    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.getByText("Camisa Fictícia B")).toBeInTheDocument();

    await act(async () => {
      recarga.resolve({ items: LISTA, total: 2 });
    });

    expect(
      container.querySelector(".admin-stock-resultado--carregando")
    ).toBeNull();
  });

  test("resposta atrasada de um filtro antigo é descartada", async () => {
    montar();
    await screen.findByText("Camisa Fictícia A");

    const antiga = adiado();
    getStock.mockReturnValueOnce(antiga.promise);
    userEvent.selectOptions(screen.getByLabelText("Filtrar por tamanho"), "1");
    await screen.findByText("Carregando estoque...");

    getStock.mockResolvedValueOnce({ items: [LISTA[1]], total: 1 });
    userEvent.selectOptions(screen.getByLabelText("Filtrar por tamanho"), "2");
    expect(await screen.findByText("1 tamanho")).toBeInTheDocument();

    await act(async () => {
      antiga.resolve({ items: LISTA, total: 2 });
    });

    expect(screen.getByText("1 tamanho")).toBeInTheDocument();
    expect(screen.queryByText("Camisa Fictícia A")).not.toBeInTheDocument();
  });

  test("erro: mensagem sem skeleton; 'Tentar novamente' recarrega", async () => {
    getStock.mockRejectedValueOnce(new Error("Network Error"));

    montar();

    expect(
      await screen.findByText("Não foi possível carregar o estoque.")
    ).toBeInTheDocument();
    expect(skeleton()).not.toBeInTheDocument();

    userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("Camisa Fictícia A")).toBeInTheDocument();
  });

  test("vazio: mensagem própria, sem skeleton", async () => {
    getStock.mockResolvedValue({ items: [], total: 0 });

    montar();

    expect(
      await screen.findByText("Nenhum tamanho cadastrado.")
    ).toBeInTheDocument();
    expect(skeleton()).not.toBeInTheDocument();
  });
});
