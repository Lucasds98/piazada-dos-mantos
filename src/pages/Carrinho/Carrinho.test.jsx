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
    cobertura: null,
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

const COBERTURA = {
  resultado: "COBERTO",
  cep: "80010000",
  cidade: "Curitiba",
  uf: "PR",
  subtotal: 100,
  frete: null,
  total: null,
  mensagem: "O frete é calculado no checkout.",
};

test("cidade atendida: libera a compra sem mostrar valor de frete", () => {
  setup({ cobertura: COBERTURA });

  expect(screen.getByTestId("resumo-frete")).toHaveTextContent(
    "Calculado no checkout"
  );
  expect(screen.getByTestId("resumo-frete")).not.toHaveTextContent("R$");
  expect(screen.getByText("Curitiba/PR")).toBeInTheDocument();
  expect(screen.getByText(/calculado no checkout\./)).toBeInTheDocument();
  expect(screen.queryByText("Total")).not.toBeInTheDocument();
  expect(finalizar()).toBeEnabled();
  expect(finalizar()).not.toHaveAttribute("aria-describedby");
});

test("abrir o carrinho não verifica nada sozinho", () => {
  const calcular = jest.fn();
  setup({ calcular });

  expect(calcular).not.toHaveBeenCalled();
});

test("OUTRA_CIDADE: explica, leva ao WhatsApp e bloqueia a compra", () => {
  const resultado = "OUTRA_CIDADE";
  setup({ semValor: semValor(resultado) });

  expect(screen.getByText("Entrega para outra cidade")).toBeInTheDocument();
  expect(screen.getByText(`Mensagem ${resultado}`)).toBeInTheDocument();
  expect(screen.getByTestId("resumo-frete")).toHaveTextContent("A combinar");
  expect(finalizar()).toBeDisabled();

  const link = screen.getByRole("link", { name: /WhatsApp/ });
  const url = new URL(link.getAttribute("href"));

  expect(url.origin + url.pathname).toBe("https://wa.me/5541999716047");
  expect(url.searchParams.get("text")).toContain("83000-000");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test.each([
  ["CEP não informado", { podeCalcular: false }, /Informe e verifique seu CEP/],
  ["CEP digitado, sem verificar", {}, /Clique em “Verificar CEP”/],
  [
    "verificação pendente",
    { loading: true, podeCalcular: false },
    /Aguarde a verificação/,
  ],
  [
    "nova verificação pendente",
    { loading: true, podeCalcular: false, cobertura: COBERTURA },
    /Aguarde a verificação/,
  ],
  [
    "CEP inválido",
    { error: { tipo: "invalido", mensagem: "CEP não encontrado." } },
    /Confira o CEP/,
  ],
  [
    "serviço de CEP fora do ar",
    { error: { tipo: "indisponivel", mensagem: "Tente mais tarde." } },
    /Verifique o CEP novamente/,
  ],
])("%s: bloqueia a compra e orienta o cliente", (_caso, frete, orientacao) => {
  setup(frete);

  expect(finalizar()).toBeDisabled();
  expect(finalizar()).toHaveAccessibleDescription(orientacao);
});
