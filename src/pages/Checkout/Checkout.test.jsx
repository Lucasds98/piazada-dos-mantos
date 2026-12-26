import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import Checkout from "./Checkout";

import useCart from "../../hooks/useCart";
import useCreateOrder from "../../hooks/useCreateOrder";
import useShippingQuote from "../../hooks/useShippingQuote";

jest.mock("react-hot-toast", () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();

  return { __esModule: true, default: toast };
});

jest.mock("../../hooks/useCart", () => jest.fn());
jest.mock("../../hooks/useCreateOrder", () => jest.fn());
jest.mock("../../hooks/useShippingQuote", () => jest.fn());

// A lista real de endereços não é o alvo: só seleciona um endereço salvo
const ENDERECO = {
  id: 130,
  destinatario: "Cliente Teste",
  cep: "83323000",
  endereco: "Rua das Camisas",
  numero: "S/N",
  complemento: "Bloco B",
  bairro: "Centro",
  cidade: "Pinhais",
  estado: "PR",
};

jest.mock("../../components/Address/AddressManager", () => ({ onSelect }) => (
  <button type="button" onClick={() => onSelect(ENDERECO)}>
    Usar endereço salvo
  </button>
));

const ITEM = {
  id: 7,
  quantidade: 2,
  modoVenda: "PRONTA_ENTREGA",
  valorUnitario: 99.9,
  valorUnitarioAtual: 99.9,
  valorTotal: 199.8,
  valorTotalAtual: 199.8,
  product: { nome: "Camisa Teste Home" },
  variant: null,
  tamanho: { nome: "M" },
};

const COTACAO = {
  resultado: "CALCULADO",
  cep: "83323000",
  modalidade: {
    codigo: "ENTREGA_LOCAL",
    nome: "Entrega local",
    prazoDiasUteis: null,
  },
  subtotal: 199.8,
  frete: 10,
  total: 209.8,
  freteGratis: false,
  faltaParaFreteGratis: 100.21,
  distanciaKm: 3,
  faixa: "FAIXA_1",
};

// Intl usa espaço não separável depois de "R$"
const money = (texto) =>
  new RegExp(
    texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s/g, "\\s")
  );

let submit;
let refreshCart;

function setup({
  items = [ITEM],
  cotacao = COTACAO,
  freteError = null,
  semValor = null,
  calcular = jest.fn(),
  pedido = {},
} = {}) {
  refreshCart = jest.fn();
  submit = jest.fn().mockResolvedValue({ order: { id: 55 } });

  useCart.mockReturnValue({
    cart: { subtotalAtual: 199.8 },
    items,
    subtotal: 199.8,
    quantidadeTotal: items.reduce((n, item) => n + item.quantidade, 0),
    loading: false,
    error: null,
    refreshCart,
  });

  useCreateOrder.mockReturnValue({
    submit,
    submitting: false,
    error: null,
    ...pedido,
  });

  useShippingQuote.mockReturnValue({
    cep: "",
    setCep: jest.fn(),
    calcular,
    podeCalcular: true,
    loading: false,
    error: freteError,
    cotacao,
    semValor,
  });

  return render(
    <MemoryRouter initialEntries={["/checkout"]}>
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/pedido-confirmado/:id" element={<PaginaDoPedido />} />
      </Routes>
    </MemoryRouter>
  );
}

// Mostra o que o checkout entregou à página do pedido
function PaginaDoPedido() {
  const location = useLocation();

  const sufixo = location.state?.iniciarPagamento ? " (abrir pagamento)" : "";

  return <p>{`Página do pedido${sufixo}`}</p>;
}

async function escolherEnderecoEPagamento() {
  await userEvent.click(screen.getByText("Usar endereço salvo"));
  await userEvent.click(screen.getByLabelText("Pix"));
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Checkout — frete", () => {
  it("mostra modalidade, valor e prazo não configurado (sem estimar)", async () => {
    setup();
    await userEvent.click(screen.getByText("Usar endereço salvo"));

    expect(screen.getByTestId("checkout-frete-modalidade")).toHaveTextContent(
      "Entrega local"
    );
    expect(screen.getByTestId("checkout-frete-valor")).toHaveTextContent(
      money("R$ 10,00")
    );
    expect(screen.getByTestId("checkout-frete-prazo")).toHaveTextContent(
      "Prazo de entrega: a confirmar pela loja"
    );
  });

  it("prazo informado pelo backend é exibido como veio", async () => {
    setup({
      cotacao: {
        ...COTACAO,
        modalidade: { ...COTACAO.modalidade, prazoDiasUteis: 3 },
      },
    });
    await userEvent.click(screen.getByText("Usar endereço salvo"));

    expect(screen.getByTestId("checkout-frete-prazo")).toHaveTextContent(
      "Prazo de entrega: até 3 dias úteis"
    );
  });

  it.each([
    ["A_COMBINAR", "Frete a combinar"],
    ["OUTRA_CIDADE", "Entrega para outra cidade"],
  ])(
    "%s: mostra o WhatsApp e não permite finalizar nem pagar",
    async (resultado, titulo) => {
      setup({
        cotacao: null,
        semValor: {
          resultado,
          cep: "83323000",
          cidade: "Cidade Teste",
          uf: "PR",
          subtotal: 199.8,
          frete: null,
          total: null,
          mensagem: "Combine o frete com a loja.",
        },
      });
      await escolherEnderecoEPagamento();

      expect(screen.getByText(titulo)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
        "href",
        expect.stringContaining("https://wa.me/5541999716047?text=")
      );
      expect(screen.getByTestId("checkout-resumo-frete")).toHaveTextContent(
        "A combinar"
      );
      expect(screen.getByTestId("checkout-resumo-total")).toHaveTextContent(
        "A combinar"
      );

      const finalizar = screen.getByRole("button", {
        name: "Finalizar pedido",
      });
      expect(finalizar).toBeDisabled();
      await userEvent.click(finalizar);
      expect(submit).not.toHaveBeenCalled();
    }
  );

  it("backend recusa por frete não calculado: recota para mostrar o motivo", async () => {
    const calcular = jest.fn();
    setup({ calcular });
    submit.mockResolvedValue({
      error: { status: 409, code: "FRETE_NAO_CALCULADO", mensagem: "x" },
    });
    await escolherEnderecoEPagamento();
    await userEvent.click(
      screen.getByRole("button", { name: "Finalizar pedido" })
    );

    await waitFor(() => expect(calcular).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Página do pedido/)).not.toBeInTheDocument();
  });

  it("recusado por frete a combinar: a mensagem aparece uma única vez", async () => {
    const mensagem = "O frete é combinado diretamente com a loja.";
    setup({
      cotacao: null,
      semValor: {
        resultado: "A_COMBINAR",
        cep: "83323000",
        cidade: "Pinhais",
        uf: "PR",
        subtotal: 199.8,
        frete: null,
        total: null,
        mensagem,
      },
      pedido: {
        error: { status: 409, code: "FRETE_NAO_CALCULADO", mensagem },
      },
    });
    await escolherEnderecoEPagamento();

    expect(screen.getAllByText(mensagem)).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Finalizar pedido" })
    ).toBeDisabled();
  });

  it("falha no cálculo (rota indisponível): mostra o erro e não permite finalizar", async () => {
    setup({
      cotacao: null,
      freteError: {
        tipo: "indisponivel",
        mensagem: "Não foi possível calcular o frete agora.",
      },
    });
    await escolherEnderecoEPagamento();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível calcular o frete agora"
    );
    expect(
      screen.getByRole("button", { name: "Finalizar pedido" })
    ).toBeDisabled();
    expect(
      screen.getByText("Calcule o frete para o endereço escolhido.")
    ).toBeInTheDocument();
  });

  it("itens sob encomenda: avisa que seguem o prazo de produção", async () => {
    setup({
      items: [{ ...ITEM, modoVenda: "SOB_ENCOMENDA", prazoDias: 30 }],
    });
    await userEvent.click(screen.getByText("Usar endereço salvo"));

    expect(
      screen.getByText(/Itens sob encomenda são enviados após o prazo/)
    ).toBeInTheDocument();
  });
});

describe("Checkout — resumo", () => {
  it("itens com quantidade, preço unitário, subtotal, frete e total", async () => {
    setup();
    await escolherEnderecoEPagamento();

    const resumo = screen.getByRole("complementary");

    expect(within(resumo).getByText("Camisa Teste Home")).toBeInTheDocument();
    expect(
      within(resumo).getByTestId("checkout-item-unitario")
    ).toHaveTextContent(money("2 × R$ 99,90"));
    expect(
      within(resumo).getByText(money("R$ 199,80"), { selector: "strong" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("checkout-resumo-frete")).toHaveTextContent(
      money("R$ 10,00")
    );
    expect(screen.getByTestId("checkout-resumo-total")).toHaveTextContent(
      money("R$ 209,80")
    );
  });

  it("revisão mostra o endereço escolhido, inclusive S/N e complemento", async () => {
    setup();
    await escolherEnderecoEPagamento();

    const entrega = screen.getByTestId("checkout-revisao-entrega");

    expect(entrega).toHaveTextContent("Cliente Teste");
    expect(entrega).toHaveTextContent("Rua das Camisas, S/N — Bloco B");
    expect(entrega).toHaveTextContent("CEP 83323-000");
  });
});

describe("Checkout — finalização", () => {
  it("bloqueia sem endereço e sem forma de pagamento", () => {
    setup();

    expect(
      screen.getByRole("button", { name: "Finalizar pedido" })
    ).toBeDisabled();
    expect(
      screen.getByText("Selecione um endereço de entrega.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Escolha a forma de pagamento.")
    ).toBeInTheDocument();
  });

  it("envia só o endereço escolhido, o pagamento e o total revisado", async () => {
    setup();
    await escolherEnderecoEPagamento();

    await userEvent.click(
      screen.getByRole("button", { name: "Finalizar pedido" })
    );

    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith({
      enderecoId: 130,
      metodoPagamento: "PIX",
      totalEsperado: 209.8,
      conversoesConfirmadas: undefined,
    });
    expect(await screen.findByText(/^Página do pedido/)).toBeInTheDocument();
  });

  it("só Pix e cartão de crédito (Checkout InfinitePay)", () => {
    setup();

    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByLabelText("Pix")).toBeInTheDocument();
    expect(screen.getByLabelText("Cartão de crédito")).toBeInTheDocument();
    expect(screen.queryByLabelText("Boleto")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Dinheiro")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cartão de débito")).not.toBeInTheDocument();
  });

  it("pedido criado: a página do pedido recebe o pedido para abrir o pagamento", async () => {
    setup();
    await userEvent.click(screen.getByText("Usar endereço salvo"));
    await userEvent.click(screen.getByLabelText("Cartão de crédito"));

    await userEvent.click(
      screen.getByRole("button", { name: "Finalizar pedido" })
    );

    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ metodoPagamento: "CREDIT_CARD" })
    );
    expect(
      await screen.findByText("Página do pedido (abrir pagamento)")
    ).toBeInTheDocument();
  });

  it("erro na criação: permanece no checkout e recarrega o carrinho", async () => {
    setup();
    submit.mockResolvedValue({
      error: { status: 409, mensagem: "Seu carrinho foi alterado." },
    });
    await escolherEnderecoEPagamento();

    await userEvent.click(
      screen.getByRole("button", { name: "Finalizar pedido" })
    );

    await waitFor(() => expect(refreshCart).toHaveBeenCalled());
    expect(screen.queryByText("Página do pedido")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Finalizar pedido" })
    ).toBeInTheDocument();
  });

  it("enquanto envia, o botão fica desabilitado", async () => {
    setup({ pedido: { submitting: true } });
    await escolherEnderecoEPagamento();

    expect(
      screen.getByRole("button", { name: "Finalizando pedido..." })
    ).toBeDisabled();
  });

  it("carrinho vazio: não mostra o checkout", () => {
    setup({ items: [] });

    expect(screen.getByText("Seu carrinho está vazio.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Finalizar pedido" })
    ).not.toBeInTheDocument();
  });
});
