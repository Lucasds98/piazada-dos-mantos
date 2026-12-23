import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import Produto from "./Produto";

import useProduct from "../hooks/product/useProduct";
import { calculateVariantPrice } from "../api/products";

// Carrinho controlado pelo teste (itens no formato da API /cart)
let mockItems = [];
const mockListeners = new Set();
const mockAddItem = jest.fn();

jest.mock("../hooks/useCart", () => {
  const { useEffect, useReducer } = require("react");

  return () => {
    const [, rerender] = useReducer((n) => n + 1, 0);

    useEffect(() => {
      mockListeners.add(rerender);

      return () => mockListeners.delete(rerender);
    }, []);

    return { items: mockItems, addItem: mockAddItem, openDrawer: () => {} };
  };
});

jest.mock("../hooks/product/useProduct", () => jest.fn());
jest.mock("../hooks/useFavorites", () => () => ({
  isFavorite: () => false,
  toggleFavorite: () => {},
}));
jest.mock("../api/products", () => ({ calculateVariantPrice: jest.fn() }));
// Galeria simulada: registra as imagens recebidas
const mockGallery = jest.fn(() => null);
jest.mock(
  "../components/ProductDetailGallery/ProductDetailGallery",
  () => (props) => mockGallery(props)
);

function setCart(items) {
  act(() => {
    mockItems = items;
    mockListeners.forEach((rerender) => rerender());
  });
}

const linha = (productSizeId, quantidade, modoVenda = "PRONTA_ENTREGA") => ({
  id: `${productSizeId}-${modoVenda}`,
  productSizeId,
  quantidade,
  modoVenda,
});

// M (id 11): sem encomenda · G (id 12): aceita encomenda · estoque 4 cada
function buildProduct() {
  const size = (id, nome, aceitaEncomenda) => ({
    id,
    aceitaEncomenda,
    size: { id, nome, ativo: true },
    estoque: { quantidade: 4, reservado: 0 },
  });

  return {
    id: 92,
    nome: "Camisa Teste",
    images: [],
    variants: [
      {
        id: 1,
        ativo: true,
        ordem: 1,
        nome: "Torcedor",
        modelo: "TORCEDOR",
        manga: "SHORT",
        preco: "159.99",
        prazoDias: 30,
        images: [],
        photos: [],
        patches: [],
        sizes: [size(11, "M", false), size(12, "G", true)],
      },
    ],
  };
}

function renderProduto() {
  render(
    <MemoryRouter initialEntries={["/produto/92"]}>
      <Routes>
        <Route path="/produto/:id" element={<Produto />} />
        <Route path="/carrinho" element={<p>Página do carrinho</p>} />
      </Routes>
    </MemoryRouter>
  );
}

const aumentar = () =>
  screen.getByRole("button", { name: "Aumentar quantidade" });
const adicionar = () =>
  screen.getByRole("button", { name: /Adicionar ao Carrinho/ });

async function escolherTamanho(nome) {
  userEvent.click(
    await screen.findByRole("button", { name: new RegExp(`^${nome} —`) })
  );
}

function clicarMais(vezes) {
  for (let i = 0; i < vezes; i += 1) userEvent.click(aumentar());
}

beforeEach(() => {
  jest.clearAllMocks();
  mockItems = [];

  useProduct.mockReturnValue({
    product: buildProduct(),
    loading: false,
    error: null,
    reload: jest.fn(),
  });
  calculateVariantPrice.mockResolvedValue({ total: 159.99 });
});

test("sem encomenda: com 2 no carrinho, permite somente mais 2", async () => {
  mockItems = [linha(11, 2)];

  renderProduto();
  await escolherTamanho("M");

  expect(
    await screen.findByText(
      "Até 2 unidades disponíveis (2 unidades já no carrinho)"
    )
  ).toBeInTheDocument();

  clicarMais(1);

  expect(aumentar()).toBeDisabled();
  expect(adicionar()).toBeEnabled();
});

test("linhas sob encomenda e de outros tamanhos não reduzem o limite", async () => {
  mockItems = [linha(11, 3, "SOB_ENCOMENDA"), linha(12, 4)];

  renderProduto();
  await escolherTamanho("M");

  expect(
    await screen.findByText("Até 4 unidades disponíveis")
  ).toBeInTheDocument();

  clicarMais(3);

  expect(aumentar()).toBeDisabled();
});

test("com encomenda: 2 no carrinho e pedido de 3 mostra 2 pronta + 1 encomenda", async () => {
  mockItems = [linha(12, 2)];

  renderProduto();
  await escolherTamanho("G");
  clicarMais(2);

  expect(
    (await screen.findAllByText("2 pronta entrega + 1 sob encomenda")).length
  ).toBeGreaterThan(0);
  expect(aumentar()).toBeEnabled();
});

test("todo o estoque no carrinho, sem encomenda: bloqueia e explica", async () => {
  mockItems = [linha(11, 4)];

  renderProduto();
  await escolherTamanho("M");

  expect(
    (await screen.findAllByText("Todas as unidades já estão no carrinho"))
      .length
  ).toBeGreaterThan(0);
  expect(
    screen.getByText(
      "Você já tem no carrinho todo o estoque deste tamanho (4 unidades)"
    )
  ).toBeInTheDocument();
  expect(adicionar()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Comprar Agora" })).toBeDisabled();
  expect(mockAddItem).not.toHaveBeenCalled();
});

test("todo o estoque no carrinho, com encomenda: segue vendendo sob encomenda", async () => {
  mockItems = [linha(12, 4)];

  renderProduto();
  await escolherTamanho("G");

  expect(
    await screen.findByText(
      "Todo o estoque já está no carrinho (4 unidades já no carrinho) · novas unidades seguem sob encomenda"
    )
  ).toBeInTheDocument();
  expect((await screen.findAllByText("Sob encomenda")).length).toBeGreaterThan(
    0
  );
  expect(adicionar()).toBeEnabled();
});

test("o limite é atualizado depois de adicionar ao carrinho", async () => {
  // A API devolve o carrinho e o contexto passa a ter os novos itens
  mockAddItem.mockImplementation(async (payload) => {
    setCart([linha(payload.productSizeId, payload.quantidade)]);

    return { items: mockItems };
  });

  renderProduto();
  await escolherTamanho("M");
  clicarMais(2); // 3 unidades

  userEvent.click(adicionar());

  await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
  expect(mockAddItem.mock.calls[0][0]).toMatchObject({
    productSizeId: 11,
    quantidade: 3,
  });

  // Restou 1 unidade livre: a quantidade cai para 1 e o "+" trava
  expect(
    await screen.findByText(
      "Até 1 unidade disponível (3 unidades já no carrinho)"
    )
  ).toBeInTheDocument();
  expect(aumentar()).toBeDisabled();

  // Adicionando a última unidade, a compra pronta entrega é bloqueada
  setCart([linha(11, 4)]);

  await waitFor(() => expect(adicionar()).toBeDisabled());
});

test("recusa da API (409) não altera a página: o carrinho trata a mensagem", async () => {
  // CartContext.addItem devolve null quando a API recusa (ver CartContext.test)
  mockAddItem.mockResolvedValue(null);

  renderProduto();
  await escolherTamanho("M");

  userEvent.click(adicionar());

  await waitFor(() => expect(mockAddItem).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(adicionar()).toBeEnabled());
  expect(screen.queryByText("Página do carrinho")).not.toBeInTheDocument();
});

test("personalização continua sob encomenda mesmo com estoque no carrinho", async () => {
  mockItems = [linha(12, 2)];

  renderProduto();
  await escolherTamanho("G");

  userEvent.click(
    await screen.findByRole("checkbox", { name: /Personaliza/i })
  );

  expect(
    await screen.findByText("Disponível para encomenda")
  ).toBeInTheDocument();
});

test("galeria: imagens e fotos da versão no R2 usam a URL absoluta da API", async () => {
  const R2 = "https://img.exemplo.com/variantes/1";
  const product = buildProduct();
  product.variants[0].images = [
    { url: `${R2}/imagens/a.jpg`, principal: true, ordem: 0 },
  ];
  product.variants[0].photos = [{ url: `${R2}/fotos/b.png` }];
  useProduct.mockReturnValue({
    product,
    loading: false,
    error: null,
    reload: jest.fn(),
  });

  renderProduto();

  await waitFor(() => expect(mockGallery).toHaveBeenCalled());

  const { images } = mockGallery.mock.calls.at(-1)[0];

  expect(images.map((image) => image.src)).toEqual([
    `${R2}/imagens/a.jpg`,
    `${R2}/fotos/b.png`,
  ]);
});
