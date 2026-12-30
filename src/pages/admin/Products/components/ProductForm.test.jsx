import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import toast from "react-hot-toast";

import {
  createProduct,
  getProducts,
  updateProduct,
} from "../../../../api/products";

import ProductForm from "./ProductForm";

jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));
jest.mock("../../../../api/products", () => ({
  createProduct: jest.fn(),
  updateProduct: jest.fn(),
  getProducts: jest.fn(),
}));
jest.mock("../../../../hooks/product/useProductOptions", () => () => ({
  brandOptions: [{ value: 1, label: "Marca Fictícia" }],
  categoryOptions: [{ value: 1, label: "Clubes" }],
  teamOptions: [
    { value: 1, label: "Athletico-PR" },
    { value: 2, label: "Atlético-MG" },
  ],
}));
jest.mock("./ProductVariants/ProductVariants", () => () => null);

const DUPLICADA =
  "Este código de pasta já está cadastrado para este time. Informe outro código.";
const PASTA = "24-25-01";

// Produtos já cadastrados, por time (a API filtra por teamId)
const CADASTRADOS = { 1: [{ id: 10, folder: PASTA }], 2: [] };

const PRODUTO = {
  id: 10,
  nome: "Camisa Fictícia",
  slug: "camisa-ficticia",
  folder: PASTA,
  brand: { id: 1 },
  category: { id: 1 },
  team: { id: 1 },
};

const campoPasta = () => screen.getByPlaceholderText("25-26-01");
const seletor = (nome) => document.querySelector(`select[name="${nome}"]`);

const campoSku = () => screen.getByPlaceholderText("FLA-HOME-2025");

function novoProduto({ time, pasta = PASTA, sku = "" }) {
  render(<ProductForm mode="create" />, { wrapper: MemoryRouter });

  userEvent.type(
    document.querySelector('input[name="nome"]'),
    "Camisa Fictícia"
  );
  userEvent.type(campoPasta(), pasta);
  if (sku) userEvent.type(campoSku(), sku);
  userEvent.selectOptions(seletor("brandId"), "1");
  userEvent.selectOptions(seletor("categoryId"), "1");
  userEvent.selectOptions(seletor("teamId"), String(time));
  userEvent.click(screen.getByRole("button", { name: "Salvar Produto" }));
}

function editar(produto) {
  render(<ProductForm mode="edit" product={produto} />, {
    wrapper: MemoryRouter,
  });
}

const salvar = () =>
  userEvent.click(screen.getByRole("button", { name: "Salvar Alterações" }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getProducts.mockImplementation(async ({ teamId }) => CADASTRADOS[teamId]);
  createProduct.mockResolvedValue({ id: 99 });
  updateProduct.mockResolvedValue({ id: 10 });
});

afterEach(() => console.error.mockRestore());

test("mesmo código em outro time: cadastra", async () => {
  novoProduto({ time: 2 });

  await waitFor(() =>
    expect(createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ teamId: 2, folder: PASTA })
    )
  );
  expect(getProducts).toHaveBeenCalledWith({ teamId: 2 });
  expect(toast.error).not.toHaveBeenCalled();
});

test.each([PASTA, ` ${PASTA} `])(
  "código '%s' repetido no mesmo time: avisa no campo e não envia",
  async (pasta) => {
    novoProduto({ time: 1, pasta });

    expect(await screen.findByText(DUPLICADA)).toBeInTheDocument();
    expect(createProduct).not.toHaveBeenCalled();
    expect(campoPasta()).toHaveFocus();
    // O que foi digitado continua no formulário
    expect(campoPasta()).toHaveValue(pasta);
  }
);

test("conflito descoberto só no backend (409) aparece no campo", async () => {
  getProducts.mockRejectedValue(new Error("rede"));
  createProduct.mockRejectedValue({
    response: {
      status: 409,
      data: { code: "PASTA_DUPLICADA", message: DUPLICADA },
    },
  });
  novoProduto({ time: 1 });

  expect(await screen.findByText(DUPLICADA)).toBeInTheDocument();
  expect(toast.error).toHaveBeenCalledTimes(1);
});

test("edição sem mudar a pasta não conflita com o próprio produto", async () => {
  editar(PRODUTO);
  salvar();

  await waitFor(() => expect(updateProduct).toHaveBeenCalledTimes(1));
  expect(toast.error).not.toHaveBeenCalled();
});

test("edição para um código usado por outro produto do time: bloqueia", async () => {
  editar({ ...PRODUTO, id: 11, folder: "24-25-02" });
  userEvent.clear(campoPasta());
  userEvent.type(campoPasta(), PASTA);
  salvar();

  expect(await screen.findByText(DUPLICADA)).toBeInTheDocument();
  expect(updateProduct).not.toHaveBeenCalled();
});

test("edição trocando o time para um que já usa o código: bloqueia", async () => {
  editar({ ...PRODUTO, id: 12, team: { id: 2 } });
  userEvent.selectOptions(seletor("teamId"), "1");
  salvar();

  expect(await screen.findByText(DUPLICADA)).toBeInTheDocument();
  expect(updateProduct).not.toHaveBeenCalled();
});

describe("SKU e código da pasta são campos diferentes", () => {
  const AVISO = /Este é o Código da Pasta/;

  test("o código da pasta não é copiado para o SKU", async () => {
    novoProduto({ time: 2 });

    await waitFor(() =>
      expect(createProduct).toHaveBeenCalledWith(
        expect.objectContaining({ teamId: 2, folder: PASTA, sku: "" })
      )
    );
  });

  test("código da pasta digitado no SKU: explica no campo e não envia", async () => {
    novoProduto({ time: 2, sku: PASTA });

    expect(await screen.findByText(AVISO)).toBeInTheDocument();
    expect(createProduct).not.toHaveBeenCalled();

    // Basta apagar o SKU para cadastrar com o mesmo código de pasta
    userEvent.clear(campoSku());
    userEvent.click(screen.getByRole("button", { name: "Salvar Produto" }));

    await waitFor(() => expect(createProduct).toHaveBeenCalledTimes(1));
  });

  test("SKU próprio é aceito", async () => {
    novoProduto({ time: 2, sku: "CAM-24-25-01" });

    await waitFor(() =>
      expect(createProduct).toHaveBeenCalledWith(
        expect.objectContaining({ folder: PASTA, sku: "CAM-24-25-01" })
      )
    );
  });

  test("produto já salvo com SKU igual à pasta continua editável", async () => {
    editar({ ...PRODUTO, sku: PASTA });
    salvar();

    await waitFor(() =>
      expect(updateProduct).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ sku: PASTA })
      )
    );
  });
});
