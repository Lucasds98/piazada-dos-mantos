import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Carrinho from "./Carrinho";

import useCart from "../../hooks/useCart";
import useShippingQuote from "../../hooks/useShippingQuote";

jest.mock("../../hooks/useCart", () => jest.fn());
jest.mock("../../hooks/useShippingQuote", () => jest.fn());

const ITEM = {
  id: 7,
  quantidade: 1,
  modoVenda: "SOB_ENCOMENDA",
  prazoDias: 30,
  valorUnitario: 100,
  valorUnitarioAtual: 100,
  valorTotal: 100,
  valorTotalAtual: 100,
  product: { nome: "Camisa Teste" },
  variant: null,
  tamanho: { nome: "M" },
};

const semValor = (resultado) => ({
  resultado,
  cep: "83000000",
  cidade: "Cidade Teste",
  uf: "PR",
  subtotal: 100,
  frete: null,
  total: null,
  mensagem: `Mensagem ${resultado}`,
});

function setup(frete = {}) {
  useCart.mockReturnValue({
    items: [ITEM],
    quantidadeTotal: 1,
    subtotal: 100,
    loading: false,
    error: null,
    busy: false,
    isItemPending: () => false,
    refreshCart: jest.fn(),
  });
  useShippingQuote.mockReturnValue({
    cep: "",
    setCep: jest.fn(),
    calcular: jest.fn(),
    podeCalcular: true,
    loading: false,
    error: null,
    cotacao: null,
    semValor: null,
    ...frete,
  });

  render(
    <MemoryRouter>
      <Carrinho />
    </MemoryRouter>
  );
}

const finalizar = () =>
  screen.getByRole("button", { name: "Finalizar compra" });

test("frete calculado: mostra o valor e libera a compra", () => {
  setup({
    cotacao: {
      resultado: "CALCULADO",
      subtotal: 100,
      frete: 20,
      total: 120,
      freteGratis: false,
      faltaParaFreteGratis: 0,
    },
  });

  expect(screen.getByTestId("resumo-frete")).toHaveTextContent(/20,00/);
  expect(screen.getByTestId("resumo-total")).toHaveTextContent(/120,00/);
  expect(screen.queryByText(/frete grátis/i)).not.toBeInTheDocument();
  expect(finalizar()).toBeEnabled();
});

test.each([
  ["A_COMBINAR", "Frete a combinar"],
  ["OUTRA_CIDADE", "Entrega para outra cidade"],
])("%s: explica, leva ao WhatsApp e bloqueia a compra", (resultado, titulo) => {
  setup({ semValor: semValor(resultado) });

  expect(screen.getByText(titulo)).toBeInTheDocument();
  expect(screen.getByText(`Mensagem ${resultado}`)).toBeInTheDocument();
  expect(screen.getByTestId("resumo-frete")).toHaveTextContent("A combinar");
  expect(screen.queryByTestId("resumo-total")).not.toBeInTheDocument();
  expect(finalizar()).toBeDisabled();

  const link = screen.getByRole("link", { name: /WhatsApp/ });
  const url = new URL(link.getAttribute("href"));

  expect(url.origin + url.pathname).toBe("https://wa.me/5541999716047");
  expect(url.searchParams.get("text")).toContain("83000-000");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

const COTACAO = {
  resultado: "CALCULADO",
  subtotal: 100,
  frete: 20,
  total: 120,
};

test.each([
  ["CEP não informado", { podeCalcular: false }, /Informe seu CEP/],
  ["CEP digitado, sem cotação", {}, /Clique em “Calcular frete”/],
  [
    "cotação pendente",
    { loading: true, podeCalcular: false },
    /Aguarde o cálculo/,
  ],
  [
    "recálculo pendente",
    { loading: true, podeCalcular: false, cotacao: COTACAO },
    /Aguarde o cálculo/,
  ],
  [
    "CEP inválido",
    { error: { tipo: "invalido", mensagem: "CEP não encontrado." } },
    /Confira o CEP/,
  ],
  [
    "falha na rota",
    { error: { tipo: "indisponivel", mensagem: "Tente mais tarde." } },
    /Calcule o frete novamente/,
  ],
  [
    "limite de consultas",
    { error: { tipo: "limite", mensagem: "Aguarde 8 minutos." } },
    /Aguarde o tempo indicado/,
  ],
])("%s: bloqueia a compra e orienta o cliente", (_caso, frete, orientacao) => {
  setup(frete);

  expect(finalizar()).toBeDisabled();
  expect(finalizar()).toHaveAccessibleDescription(orientacao);
});

test("cotação válida: sem orientação de bloqueio", () => {
  setup({ cotacao: COTACAO });

  expect(finalizar()).toBeEnabled();
  expect(finalizar()).not.toHaveAttribute("aria-describedby");
});
