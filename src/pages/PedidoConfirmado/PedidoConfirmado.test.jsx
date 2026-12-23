import { configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import PedidoConfirmado from "./PedidoConfirmado";

import {
  createPaymentCheckout,
  getOrder,
  verifyOrderPayment,
} from "../../api/orders";

jest.mock("../../api/orders", () => ({
  getOrder: jest.fn(),
  createPaymentCheckout: jest.fn(),
  verifyOrderPayment: jest.fn(),
}));

const PEDIDO = {
  id: 55,
  codigo: "PZ-000055",
  status: "PENDING",
  subtotal: 199.8,
  frete: 10,
  total: 209.8,
  itens: [{ quantidade: 2 }],
  entrega: { cidade: "Pinhais", estado: "PR", cep: "83323000" },
  pagamento: { metodo: "PIX", status: "PENDING", valor: 209.8, online: false },
};

const PAGO = {
  ...PEDIDO,
  status: "PAID",
  pagamento: { ...PEDIDO.pagamento, status: "PAID", online: true },
};

const CHECKOUT_URL = "https://checkout.infinitepay.io/loja/abc";
const RETORNO =
  "?receipt_url=https%3A%2F%2Fcomprovante.example%2F1&order_nsu=nsu-1" +
  "&slug=abc123&capture_method=pix&transaction_nsu=tx-1";

// URL atual (para conferir que os parâmetros do retorno saem da barra)
function UrlAtual() {
  const location = useLocation();

  return (
    <output data-testid="url">{location.pathname + location.search}</output>
  );
}

function renderPedido(entry = "/pedido-confirmado/55") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route
          path="/pedido-confirmado/:id"
          element={
            <>
              <PedidoConfirmado />
              <UrlAtual />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

// Carregamento → efeito → verificação: com a suíte inteira em paralelo o
// padrão de 1 s fica no limite
configure({ asyncUtilTimeout: 3000 });

const estado = () => screen.getByTestId("pedido-pagamento-estado");

let assign;
const originalLocation = window.location;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getOrder.mockResolvedValue(PEDIDO);
  assign = jest.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...originalLocation, assign },
  });
});

afterEach(() => {
  console.error.mockRestore();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: originalLocation,
  });
});

describe("PedidoConfirmado — aguardando pagamento", () => {
  it("pendente: estado claro e botão para pagar (sem dizer que foi pago)", async () => {
    renderPedido();

    expect(await screen.findByText("Aguardando pagamento")).toBeInTheDocument();
    expect(estado()).toHaveAttribute("data-estado", "aguardando");
    expect(screen.getByRole("button", { name: "Pagar agora" })).toBeEnabled();
    expect(screen.queryByText(/Pagamento confirmado/)).not.toBeInTheDocument();
    expect(verifyOrderPayment).not.toHaveBeenCalled();
  });

  it("Pagar agora: pede a URL ao backend e leva ao checkout hospedado", async () => {
    createPaymentCheckout.mockResolvedValue({ checkoutUrl: CHECKOUT_URL });
    renderPedido();

    await userEvent.click(
      await screen.findByRole("button", { name: "Pagar agora" })
    );

    expect(createPaymentCheckout).toHaveBeenCalledWith("55");
    await waitFor(() => expect(assign).toHaveBeenCalledWith(CHECKOUT_URL));
  });

  it("falha ao abrir o pagamento: mensagem, pedido preservado e nova tentativa", async () => {
    const erro = new Error("503");
    erro.response = {
      status: 503,
      data: { message: "O pagamento online está indisponível no momento." },
    };
    createPaymentCheckout.mockRejectedValueOnce(erro);
    renderPedido();

    await userEvent.click(
      await screen.findByRole("button", { name: "Pagar agora" })
    );

    expect(
      await screen.findByText(
        "O pagamento online está indisponível no momento."
      )
    ).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
    // Pedido e valores continuam na tela
    expect(screen.getByTestId("pedido-total")).toHaveTextContent("209,80");

    createPaymentCheckout.mockResolvedValue({ checkoutUrl: CHECKOUT_URL });
    await userEvent.click(screen.getByRole("button", { name: "Pagar agora" }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith(CHECKOUT_URL));
  });

  it("recém-criado (state do checkout): abre o pagamento uma única vez", async () => {
    createPaymentCheckout.mockResolvedValue({ checkoutUrl: CHECKOUT_URL });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/pedido-confirmado/55",
            state: { order: PEDIDO, iniciarPagamento: true },
          },
        ]}
      >
        <Routes>
          <Route path="/pedido-confirmado/:id" element={<PedidoConfirmado />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(assign).toHaveBeenCalledWith(CHECKOUT_URL));
    expect(createPaymentCheckout).toHaveBeenCalledTimes(1);
    // Usa o pedido da criação (sem GET extra)
    expect(getOrder).not.toHaveBeenCalled();
  });

  it("pedido cancelado: sem botão de pagamento", async () => {
    getOrder.mockResolvedValue({ ...PEDIDO, status: "CANCELED" });
    renderPedido();

    expect(await screen.findByText("Pedido cancelado")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pagar agora" })
    ).not.toBeInTheDocument();
  });

  it("forma antiga (boleto): sem pagamento online", async () => {
    getOrder.mockResolvedValue({
      ...PEDIDO,
      pagamento: { ...PEDIDO.pagamento, metodo: "BOLETO" },
    });
    renderPedido();

    expect(
      await screen.findByText(/não está disponível online/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pagar agora" })
    ).not.toBeInTheDocument();
  });

  it("recém-criado com boleto: não tenta abrir pagamento", async () => {
    const boleto = {
      ...PEDIDO,
      pagamento: { ...PEDIDO.pagamento, metodo: "BOLETO" },
    };

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/pedido-confirmado/55",
            state: { order: boleto, iniciarPagamento: true },
          },
        ]}
      >
        <Routes>
          <Route path="/pedido-confirmado/:id" element={<PedidoConfirmado />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByText(/não está disponível online/);
    expect(createPaymentCheckout).not.toHaveBeenCalled();
  });
});

describe("PedidoConfirmado — retorno do checkout", () => {
  it("confirmado pelo backend: mostra pagamento confirmado e limpa a URL", async () => {
    verifyOrderPayment.mockResolvedValue({
      resultado: "CONFIRMADO",
      pedido: PAGO,
    });
    renderPedido(`/pedido-confirmado/55${RETORNO}`);

    expect(await screen.findByText("Pagamento confirmado")).toBeInTheDocument();
    // Só os identificadores vão ao backend (nada de capture_method/receipt)
    expect(verifyOrderPayment).toHaveBeenCalledTimes(1);
    expect(verifyOrderPayment).toHaveBeenCalledWith("55", {
      orderNsu: "nsu-1",
      transactionNsu: "tx-1",
      slug: "abc123",
    });
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        /^\/pedido-confirmado\/55$/
      )
    );
    expect(screen.getByTestId("pedido-status")).toHaveTextContent("Pago");
    expect(
      screen.queryByRole("button", { name: "Pagar agora" })
    ).not.toBeInTheDocument();
  });

  it("parâmetros do navegador não confirmam: backend diz não confirmado", async () => {
    verifyOrderPayment.mockResolvedValue({
      resultado: "NAO_CONFIRMADO",
      pedido: PEDIDO,
    });
    renderPedido(`/pedido-confirmado/55${RETORNO}&paid=true`);

    expect(
      await screen.findByText("Pagamento não aprovado")
    ).toBeInTheDocument();
    expect(screen.queryByText("Pagamento confirmado")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tentar pagar novamente" })
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Atualizar status" })
    ).toBeEnabled();
  });

  it("comprovante da URL nunca aparece como confirmação", async () => {
    verifyOrderPayment.mockResolvedValue({
      resultado: "NAO_CONFIRMADO",
      pedido: PEDIDO,
    });
    renderPedido(`/pedido-confirmado/55${RETORNO}`);

    await screen.findByText("Pagamento não aprovado");
    // Os parâmetros (com o receipt_url) saem da URL; depois disso nada na
    // página menciona o comprovante
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        /^\/pedido-confirmado\/55$/
      )
    );
    expect(screen.queryByText(/comprovante/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /comprovante/i })).toBeNull();
  });

  it("sem resposta do backend: informa que está em confirmação", async () => {
    verifyOrderPayment.mockRejectedValue(new Error("Network Error"));
    renderPedido(`/pedido-confirmado/55${RETORNO}`);

    expect(
      await screen.findByText("Pagamento em confirmação")
    ).toBeInTheDocument();

    getOrder.mockResolvedValue(PAGO);
    await userEvent.click(
      screen.getByRole("button", { name: "Atualizar status" })
    );

    expect(await screen.findByText("Pagamento confirmado")).toBeInTheDocument();
  });

  it("já pago (webhook chegou antes): não consulta de novo", async () => {
    getOrder.mockResolvedValue(PAGO);
    renderPedido(`/pedido-confirmado/55${RETORNO}`);

    expect(await screen.findByText("Pagamento confirmado")).toBeInTheDocument();
    expect(verifyOrderPayment).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        /^\/pedido-confirmado\/55$/
      )
    );
  });

  it("retorno incompleto (sem slug): não consulta", async () => {
    renderPedido("/pedido-confirmado/55?transaction_nsu=tx-1");

    expect(await screen.findByText("Aguardando pagamento")).toBeInTheDocument();
    expect(verifyOrderPayment).not.toHaveBeenCalled();
  });

  it("pago em pedido cancelado: aviso de estorno", async () => {
    getOrder.mockResolvedValue({ ...PAGO, status: "CANCELED" });
    renderPedido();

    expect(
      await screen.findByText("Pagamento recebido em pedido cancelado")
    ).toBeInTheDocument();
  });

  it("aguardando: mostra até quando pagar", async () => {
    getOrder.mockResolvedValue({
      ...PEDIDO,
      pagamento: { ...PEDIDO.pagamento, online: true },
      expiraEm: "2099-12-20T15:00:00.000Z",
    });
    renderPedido();

    expect(
      await screen.findByTestId("pedido-pagamento-prazo")
    ).toHaveTextContent(/Pague até 20\/12\/2099 às .*Pague em até 2 horas/);
  });

  it("prazo vencido (antes de o backend expirar): sem botão de pagar", async () => {
    getOrder.mockResolvedValue({
      ...PEDIDO,
      expiraEm: "2020-01-01T00:00:00.000Z",
    });
    renderPedido();

    expect(
      await screen.findByText("Prazo de pagamento encerrado")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pagar agora" })
    ).not.toBeInTheDocument();
  });

  it("expirado: informa o fim do prazo e não oferece pagamento", async () => {
    getOrder.mockResolvedValue({
      ...PEDIDO,
      status: "CANCELED",
      motivoCancelamento: "EXPIRACAO",
    });
    renderPedido();

    expect(await screen.findByText("Pedido expirado")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pagar agora" })
    ).not.toBeInTheDocument();
  });

  it("pago em pedido expirado: nunca mostra compra concluída", async () => {
    getOrder.mockResolvedValue({
      ...PAGO,
      status: "CANCELED",
      motivoCancelamento: "EXPIRACAO",
    });
    renderPedido();

    expect(
      await screen.findByText("Pagamento recebido em pedido cancelado")
    ).toBeInTheDocument();
    expect(screen.queryByText("Pagamento confirmado")).not.toBeInTheDocument();
  });
});

describe("PedidoConfirmado — cabeçalho conforme o estado", () => {
  const titulo = () =>
    screen.findByRole("heading", { level: 1, name: /pedido/i });
  const icone = () => screen.getByTestId("pedido-confirmado-icone");

  it.each([
    "PENDING",
    "WAITING_PAYMENT",
    "PAID",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
  ])("%s: mantém “Pedido criado!” com o ícone de sucesso", async (status) => {
    getOrder.mockResolvedValue(
      ["PENDING", "WAITING_PAYMENT"].includes(status)
        ? { ...PEDIDO, status }
        : { ...PAGO, status }
    );
    renderPedido();

    expect(await titulo()).toHaveTextContent("Pedido criado!");
    expect(icone()).toHaveClass("pedido-confirmado-icone--sucesso");
  });

  it.each([
    ["MANUAL", "Este pedido foi cancelado"],
    ["CLIENTE", "Este pedido foi cancelado"],
    ["EXPIRACAO", "Este pedido expirou"],
  ])("CANCELED (%s): título próprio, sem sucesso", async (motivo, texto) => {
    getOrder.mockResolvedValue({
      ...PEDIDO,
      status: "CANCELED",
      motivoCancelamento: motivo,
    });
    renderPedido();

    expect(await titulo()).toHaveTextContent(texto);
    expect(screen.queryByText("Pedido criado!")).not.toBeInTheDocument();
    expect(icone()).toHaveClass("pedido-confirmado-icone--encerrado");
    expect(icone()).not.toHaveClass("pedido-confirmado-icone--sucesso");
  });

  it("pago em pedido expirado: também sem título de sucesso", async () => {
    getOrder.mockResolvedValue({
      ...PAGO,
      status: "CANCELED",
      motivoCancelamento: "EXPIRACAO",
    });
    renderPedido();

    expect(await titulo()).toHaveTextContent("Este pedido expirou");
    expect(
      screen.getByText("Pagamento recebido em pedido cancelado")
    ).toBeInTheDocument();
  });
});

describe("PedidoConfirmado — pedido estornado (REFUNDED)", () => {
  it.each(["REFUNDED", "PAID"])(
    "pagamento %s: título e quadro de estorno, sem sucesso",
    async (statusPagamento) => {
      getOrder.mockResolvedValue({
        ...PAGO,
        status: "REFUNDED",
        pagamento: { ...PAGO.pagamento, status: statusPagamento },
      });
      renderPedido();

      expect(
        await screen.findByRole("heading", { level: 1 })
      ).toHaveTextContent("Pedido estornado");
      expect(screen.getByTestId("pedido-confirmado-icone")).toHaveClass(
        "pedido-confirmado-icone--estornado"
      );
      expect(estado()).toHaveAttribute("data-estado", "estornado");
      expect(estado()).toHaveTextContent("Pagamento estornado");

      // Nem sucesso, nem cancelamento/expiração, nem cobrança
      expect(screen.queryByText("Pedido criado!")).not.toBeInTheDocument();
      expect(
        screen.queryByText("Pagamento confirmado")
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/cancelad|expir/i)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Pagar agora" })
      ).not.toBeInTheDocument();
    }
  );
});
