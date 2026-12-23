import {
  configure,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import PedidoDetalhe from "./PedidoDetalhe";

import toast from "react-hot-toast";

import { cancelOrder, getOrder } from "../../api/orders";

jest.mock("../../api/orders", () => ({
  getOrder: jest.fn(),
  cancelOrder: jest.fn(),
}));

jest.mock("react-hot-toast", () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

configure({ asyncUtilTimeout: 3000 });

const ABERTO = {
  id: 55,
  codigo: "PZM-20261220-AAAA",
  status: "WAITING_PAYMENT",
  subtotal: 90,
  desconto: 0,
  frete: 10,
  total: 100,
  itens: [],
  historico: [],
  entrega: { cidade: "Curitiba", estado: "PR", cep: "80010000" },
  acompanhamento: { codigo: "PIAZADA#ABC123", eventos: [], proximo: null },
  pagamento: { metodo: "PIX", status: "PENDING", valor: 100, online: true },
  expiraEm: "2099-12-20T15:00:00.000Z",
  canceladoEm: null,
  motivoCancelamento: null,
  podeCancelar: true,
  createdAt: "2026-12-20T13:00:00.000Z",
};

const CANCELADO = {
  ...ABERTO,
  status: "CANCELED",
  motivoCancelamento: "CLIENTE",
  canceladoEm: "2026-12-20T13:30:00.000Z",
  podeCancelar: false,
};

function renderDetalhe() {
  return render(
    <MemoryRouter initialEntries={["/pedidos/55"]}>
      <Routes>
        <Route path="/pedidos/:id" element={<PedidoDetalhe />} />
      </Routes>
    </MemoryRouter>
  );
}

const botaoCancelar = () =>
  screen.findByRole("button", { name: "Cancelar pedido" });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe("PedidoDetalhe — prazo e cancelamento pelo cliente", () => {
  it("aguardando pagamento: mostra o prazo e a opção de cancelar", async () => {
    getOrder.mockResolvedValue(ABERTO);
    renderDetalhe();

    expect(await botaoCancelar()).toBeInTheDocument();
    expect(screen.getByTestId("pedido-detalhe-prazo")).toHaveTextContent(
      /20\/12\/2099 às \d{2}:\d{2}/
    );
  });

  it.each([
    ["PAID", { status: "PAID", podeCancelar: false }],
    ["em preparação", { status: "PROCESSING", podeCancelar: false }],
    ["cancelado", CANCELADO],
  ])("%s: sem opção de cancelar", async (_caso, extra) => {
    getOrder.mockResolvedValue({ ...ABERTO, ...extra });
    renderDetalhe();

    await screen.findByRole("heading", { name: /Pedido PZM/ });
    expect(
      screen.queryByRole("button", { name: "Cancelar pedido" })
    ).not.toBeInTheDocument();
  });

  it('pede confirmação; "Voltar" não cancela', async () => {
    getOrder.mockResolvedValue(ABERTO);
    renderDetalhe();

    await userEvent.click(await botaoCancelar());

    expect(
      screen.getByRole("heading", { name: "Cancelar este pedido?" })
    ).toBeInTheDocument();
    expect(screen.getByText(/voltam ao estoque/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));

    expect(cancelOrder).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("heading", { name: "Cancelar este pedido?" })
    ).not.toBeInTheDocument();
  });

  it("confirmado: cancela e mostra o pedido atualizado pelo backend", async () => {
    getOrder.mockResolvedValue(ABERTO);
    cancelOrder.mockResolvedValue(CANCELADO);
    renderDetalhe();

    await userEvent.click(await botaoCancelar());
    await userEvent.click(
      screen.getByRole("button", { name: "Sim, cancelar pedido" })
    );

    expect(cancelOrder).toHaveBeenCalledWith(55);
    expect(
      await screen.findByTestId("pedido-detalhe-cancelamento")
    ).toHaveTextContent(/Cancelado por você em 20\/12\/2026 às/);
    expect(
      screen.queryByRole("button", { name: "Cancelar pedido" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("pedido-detalhe-prazo")
    ).not.toBeInTheDocument();
  });

  it("recusado (pagamento confirmado no meio tempo): mostra o motivo e recarrega o pedido", async () => {
    getOrder.mockResolvedValueOnce(ABERTO).mockResolvedValue({
      ...ABERTO,
      status: "PAID",
      podeCancelar: false,
      pagamento: { ...ABERTO.pagamento, status: "PAID" },
    });
    const erro = new Error("HTTP 409");
    erro.response = {
      status: 409,
      data: {
        code: "PEDIDO_JA_PAGO",
        message: "O pagamento deste pedido foi confirmado.",
      },
    };
    cancelOrder.mockRejectedValue(erro);
    renderDetalhe();

    await userEvent.click(await botaoCancelar());
    await userEvent.click(
      screen.getByRole("button", { name: "Sim, cancelar pedido" })
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "O pagamento deste pedido foi confirmado."
      )
    );
    await waitFor(() => expect(getOrder).toHaveBeenCalledTimes(2));
    // Pedido recarregado já pago: sem opção de cancelar
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Cancelar pedido" })
      ).not.toBeInTheDocument()
    );
  });

  it("falha de rede: mantém o modal com a mensagem para tentar de novo", async () => {
    getOrder.mockResolvedValue(ABERTO);
    cancelOrder.mockRejectedValue(new Error("Network Error"));
    renderDetalhe();

    await userEvent.click(await botaoCancelar());
    await userEvent.click(
      screen.getByRole("button", { name: "Sim, cancelar pedido" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível cancelar o pedido. Tente novamente."
    );
    expect(
      screen.getByRole("heading", { name: "Cancelar este pedido?" })
    ).toBeInTheDocument();
    expect(getOrder).toHaveBeenCalledTimes(1);
  });
});

// Acompanhamento como o backend devolve: "Compra confirmada" é gravada na
// criação do pedido, antes do pagamento.
const ACOMPANHAMENTO = {
  codigo: "PIAZADA#ABC123",
  atual: {
    evento: "COMPRA_CONFIRMADA",
    rotulo: "Compra confirmada",
    frase: "Recebemos o seu pedido",
    createdAt: "2026-12-20T13:00:00.000Z",
  },
  etapas: [
    {
      evento: "COMPRA_CONFIRMADA",
      rotulo: "Compra confirmada",
      estado: "atual",
      createdAt: "2026-12-20T13:00:00.000Z",
    },
    { evento: "VALIDACAO_FORNECEDOR", rotulo: "Validação", estado: "futura" },
  ],
};

describe("PedidoDetalhe — acompanhamento coerente com o status", () => {
  it.each([
    ["PENDING", null],
    ["WAITING_PAYMENT", null],
  ])("%s: aguardando pagamento, sem compra confirmada", async (status) => {
    getOrder.mockResolvedValue({
      ...ABERTO,
      status,
      acompanhamento: ACOMPANHAMENTO,
    });
    renderDetalhe();

    expect(
      await screen.findByTestId("order-tracking-situacao")
    ).toHaveTextContent("Aguardando a confirmação do pagamento");
    expect(screen.queryByText("Compra confirmada")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Recebemos o seu pedido")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Etapas do acompanhamento" })
    ).not.toBeInTheDocument();
    // O código de acompanhamento continua disponível
    expect(screen.getByTestId("order-tracking-codigo")).toHaveTextContent(
      "PIAZADA#ABC123"
    );
  });

  it.each(["PAID", "PROCESSING", "SHIPPED", "DELIVERED"])(
    "%s: mantém o acompanhamento do backend",
    async (status) => {
      getOrder.mockResolvedValue({
        ...ABERTO,
        status,
        podeCancelar: false,
        pagamento: { ...ABERTO.pagamento, status: "PAID" },
        acompanhamento: ACOMPANHAMENTO,
      });
      renderDetalhe();

      expect(
        await screen.findByTestId("order-tracking-destaque")
      ).toHaveTextContent("Recebemos o seu pedido");
      expect(
        screen.getByRole("list", { name: "Etapas do acompanhamento" })
      ).toHaveTextContent("Compra confirmada");
      expect(
        screen.queryByTestId("order-tracking-situacao")
      ).not.toBeInTheDocument();
    }
  );

  it.each([
    ["MANUAL", "Pedido cancelado pela loja"],
    ["CLIENTE", "Pedido cancelado por você"],
    ["EXPIRACAO", "Pedido expirado"],
  ])("CANCELED (%s): mostra a situação real", async (motivo, titulo) => {
    getOrder.mockResolvedValue({
      ...CANCELADO,
      motivoCancelamento: motivo,
      acompanhamento: ACOMPANHAMENTO,
    });
    renderDetalhe();

    expect(
      await screen.findByTestId("order-tracking-situacao")
    ).toHaveTextContent(titulo);
    expect(screen.queryByText("Compra confirmada")).not.toBeInTheDocument();
  });
});

describe("PedidoDetalhe — selo do cabeçalho", () => {
  it.each([
    ["EXPIRACAO", "Expirado", "Cancelado"],
    ["CLIENTE", "Cancelado", "Expirado"],
    ["MANUAL", "Cancelado", "Expirado"],
  ])("CANCELED (%s): selo %s, igual à lista", async (motivo, selo, ausente) => {
    getOrder.mockResolvedValue({ ...CANCELADO, motivoCancelamento: motivo });
    renderDetalhe();

    const cabecalho = await screen.findByRole("banner");

    expect(within(cabecalho).getByText(selo)).toBeInTheDocument();
    expect(within(cabecalho).queryByText(ausente)).not.toBeInTheDocument();
  });
});

describe("PedidoDetalhe — imagem histórica dos itens", () => {
  const R2 =
    "https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg";
  const item = (id, imagem) => ({
    id,
    imagem,
    nomeProduto: `Camisa ${id}`,
    variante: "Torcedor",
    tamanho: "M",
    quantidade: 1,
    precoUnitario: 90,
    subtotal: 90,
    modoVenda: "PRONTA_ENTREGA",
  });

  it("exibe a imagem gravada no pedido como foi salva (R2 ou /images)", async () => {
    getOrder.mockResolvedValue({
      ...ABERTO,
      itens: [
        item(1, R2),
        item(2, "/images/pais/liga/time/pasta/variants/7/00.jpg"),
        item(3, null),
      ],
    });

    renderDetalhe();

    await screen.findByText("Camisa 1");

    // Imagens dos itens têm alt vazio (papel "presentation"); o item sem
    // imagem não gera <img>
    const fontes = screen
      .getAllByRole("presentation", { hidden: true })
      .map((img) => img.getAttribute("src"));

    expect(fontes).toEqual([
      R2,
      "/images/pais/liga/time/pasta/variants/7/00.jpg",
    ]);
  });
});
