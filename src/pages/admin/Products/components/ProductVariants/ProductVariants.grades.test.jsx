import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import ProductForm from "../ProductForm";
import { getProducts, updateProduct } from "../../../../../api/products";
import {
  createVariantSize,
  getVariants,
} from "../../../../../api/productVariants";
import { getSizes } from "../../../../../api/sizes";

// Formulário real do produto + versões reais: só a API é simulada
jest.mock("../../../../../api/products", () => ({
  createProduct: jest.fn(),
  updateProduct: jest.fn(),
  getProducts: jest.fn(),
}));
jest.mock("../../../../../api/productVariants", () => ({
  getVariants: jest.fn(),
  createVariantSize: jest.fn(),
}));
jest.mock("../../../../../api/sizes", () => ({ getSizes: jest.fn() }));
jest.mock("../../../../../hooks/product/useProductOptions", () => () => ({
  brandOptions: [],
  categoryOptions: [],
  teamOptions: [],
}));
jest.mock("./VariantGallery", () => () => null);
jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

const ADULTO_M = { id: 2, nome: "M", grade: "ADULTO", ordem: 1, ativo: true };
const INFANTIL = [
  { id: 20, nome: "16", grade: "INFANTIL", ordem: 1, ativo: true },
  { id: 21, nome: "18", grade: "INFANTIL", ordem: 2, ativo: true },
];

const vinculo = (id, size) => ({
  id,
  sizeId: size.id,
  size,
  sku: `SKU-${size.nome}`,
  aceitaEncomenda: false,
  estoque: { quantidade: 0, reservado: 0 },
});

const produto = (tipo) => ({
  id: 10,
  nome: "Camisa",
  slug: "camisa",
  folder: "a",
  tipo,
  brand: { id: 1 },
  category: { id: 1 },
  team: { id: 1 },
  images: [],
});

function abrir(tipo, sizes = []) {
  getVariants.mockResolvedValue([
    {
      id: 7,
      nome: "Torcedor",
      modelo: "TORCEDOR",
      manga: "SHORT",
      ordem: 0,
      ativo: true,
      prazoDias: null,
      sku: "S",
      preco: "100",
      images: [],
      sizes,
    },
  ]);
  render(<ProductForm mode="edit" product={produto(tipo)} />, {
    wrapper: MemoryRouter,
  });
}

const caixa = (name) => screen.queryByRole("checkbox", { name });

beforeEach(() => {
  jest.clearAllMocks();
  getSizes.mockResolvedValue([ADULTO_M, ...INFANTIL]);
  getProducts.mockResolvedValue([]);
  updateProduct.mockImplementation(async (id, payload) => ({ id, ...payload }));
  createVariantSize.mockResolvedValue({});
});

test.each([null, "CLUB", "RETRO"])(
  "produto do tipo %s: somente a grade adulto",
  async (tipo) => {
    abrir(tipo);

    await waitFor(() => expect(caixa("M")).toBeEnabled());
    expect(caixa("16")).not.toBeInTheDocument();
  }
);

test("KIT_INFANTIL: somente a grade infantil, e vincula o tamanho dela", async () => {
  abrir("KIT_INFANTIL");

  await waitFor(() => expect(caixa("16")).toBeEnabled());
  expect(caixa("M")).not.toBeInTheDocument();

  userEvent.click(caixa("18"));
  await waitFor(() =>
    expect(createVariantSize).toHaveBeenCalledWith(10, 7, { sizeId: 21 })
  );
  await waitFor(() => expect(caixa("18")).toBeEnabled());
});

test("trocar o tipo troca os tamanhos na hora e libera depois de salvar", async () => {
  abrir("CLUB", [vinculo(1, ADULTO_M)]);
  await waitFor(() => expect(caixa("M")).toBeChecked());

  userEvent.selectOptions(
    screen.getByLabelText("Tipo de produto"),
    "KIT_INFANTIL"
  );

  expect(caixa("M")).not.toBeInTheDocument();
  expect(caixa("16")).toBeDisabled();
  expect(screen.getByText(/salve as alterações do produto/)).toBeVisible();

  userEvent.click(screen.getByRole("button", { name: "Salvar Alterações" }));

  await waitFor(() => expect(caixa("16")).toBeEnabled());
  expect(updateProduct).toHaveBeenCalledWith(
    10,
    expect.objectContaining({ tipo: "KIT_INFANTIL" })
  );
  // O tamanho adulto não foi apagado
  expect(
    screen.getByText(/1 tamanho da outra grade está guardado/)
  ).toBeInTheDocument();
});

test("produto antigo, sem tipo, continua salvando sem tipo", async () => {
  abrir(undefined, [vinculo(1, ADULTO_M)]);
  await waitFor(() => expect(caixa("M")).toBeChecked());

  userEvent.click(screen.getByRole("button", { name: "Salvar Alterações" }));

  await waitFor(() =>
    expect(updateProduct).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ tipo: null })
    )
  );
});

test("grade infantil vazia orienta a montá-la em Configurações", async () => {
  getSizes.mockResolvedValue([ADULTO_M]);
  abrir("KIT_INFANTIL");

  expect(await screen.findByText(/Monte a grade infantil em/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Configurações" })).toHaveAttribute(
    "href",
    "/admin/settings#grades-de-tamanhos"
  );
});
