import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import OrderDetail from "./OrderDetail";

import { getOrder } from "../../../api/orders";

jest.mock("../../../api/orders", () => ({
  getOrder: jest.fn(),
  updateOrderStatus: jest.fn(),
  registerTrackingEvent: jest.fn(),
  correctLastTrackingEvent: jest.fn(),
  updateCarrierTracking: jest.fn(),
}));

const PEDIDO = {
  id: 5,
  codigo: "PZM-20261219-AAAA",
  status: "PAID",
  cliente: { id: 10, nome: "Cliente Teste", email: "c@teste.invalid" },
  subtotal: 169.99,
  desconto: 0,
  frete: 25.9,
  total: 195.89,
  itens: [],
  historico: [],
  entrega: { cidade: "Pinhais", estado: "PR", cep: "83323000" },
  acompanhamento: { codigo: "PIAZADA#ABC123", eventos: [], proximo: null },
  acoes: {
    statusPermitidos: ["PROCESSING"],
    podeRegistrarEtapa: true,
    podeCorrigirUltima: false,
  },
  atencaoPagamento: false,
  pagamento: {
    id: 7,
    metodo: "CREDIT_CARD",
    status: "PAID",
    valor: 195.89,
    pagoEm: "2026-12-19T10:00:00.000Z",
    online: true,
    gateway: "INFINITEPAY",
    transacao: "b1f0e8d2-2222-4c8a-9a39-000000000002",
    slug: "abc123",
    comprovanteUrl: "https://comprovante.example/1",
    parcelas: 6,
    valorCobrado: 195.89,
    valorPago: 210,
    alertas: 0,
  },
  createdAt: "2026-12-19T09:00:00.000Z",
};

function renderDetail(order) {
  getOrder.mockResolvedValue(order);

  return render(
    <MemoryRouter initialEntries={["/admin/orders/5"]}>
      <Routes>
        <Route path="/admin/orders/:id" element={<OrderDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe("Admin — pagamento InfinitePay no detalhe do pedido", () => {
  it("mostra os dados confirmados: transação, parcelas, juros e comprovante", async () => {
    renderDetail(PEDIDO);

    expect(await screen.findByText("InfinitePay")).toBeInTheDocument();
    expect(screen.getByText(PEDIDO.pagamento.transacao)).toBeInTheDocument();
    expect(screen.getByText("6x")).toBeInTheDocument();
    expect(
      screen.getByText(/inclui juros do parcelamento/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Abrir na InfinitePay" })
    ).toHaveAttribute("href", "https://comprovante.example/1");
    expect(
      screen.queryByTestId("admin-order-atencao-pagamento")
    ).not.toBeInTheDocument();
  });

  it("pago em pedido cancelado: alerta de tratamento manual", async () => {
    renderDetail({
      ...PEDIDO,
      status: "CANCELED",
      atencaoPagamento: true,
      acoes: { ...PEDIDO.acoes, statusPermitidos: [] },
    });

    expect(
      await screen.findByTestId("admin-order-atencao-pagamento")
    ).toHaveTextContent("Pagamento requer tratamento manual.");
  });

  it("alerta mostra o motivo informado pelo backend", async () => {
    renderDetail({
      ...PEDIDO,
      status: "CANCELED",
      atencaoPagamento: true,
      motivosAtencaoPagamento: [
        {
          codigo: "PAGO_EM_PEDIDO_CANCELADO",
          descricao:
            "Pagamento confirmado pela InfinitePay em pedido cancelado.",
        },
      ],
      acoes: { ...PEDIDO.acoes, statusPermitidos: [] },
    });

    const alerta = await screen.findByTestId("admin-order-atencao-pagamento");
    expect(alerta).toHaveTextContent(
      "Pagamento confirmado pela InfinitePay em pedido cancelado."
    );
  });

  it("pedido sem gateway: nenhum dado da InfinitePay", async () => {
    renderDetail({
      ...PEDIDO,
      status: "PENDING",
      pagamento: {
        id: 7,
        metodo: "PIX",
        status: "PENDING",
        valor: 195.89,
        pagoEm: null,
        online: false,
        gateway: null,
        transacao: null,
        parcelas: null,
        valorCobrado: null,
        valorPago: null,
        alertas: 0,
      },
    });

    expect(await screen.findByText("Pix · Pendente")).toBeInTheDocument();
    expect(screen.queryByText("InfinitePay")).not.toBeInTheDocument();
  });

  it("aguardando pagamento: mostra o prazo de expiração", async () => {
    renderDetail({
      ...PEDIDO,
      status: "WAITING_PAYMENT",
      expiraEm: "2026-12-20T15:00:00.000Z",
    });

    expect(await screen.findByTestId("admin-order-prazo")).toHaveTextContent(
      /Prazo de pagamento: 20\/12\/2026 às .*expira automaticamente/
    );
  });

  it.each([
    ["EXPIRACAO", "Expiração automática (prazo de pagamento)"],
    ["CLIENTE", "Cancelado pelo cliente"],
    ["MANUAL", "Cancelado pelo admin"],
  ])("cancelado (%s): mostra a origem e a data", async (motivo, texto) => {
    renderDetail({
      ...PEDIDO,
      status: "CANCELED",
      motivoCancelamento: motivo,
      canceladoEm: "2026-12-20T15:00:00.000Z",
    });

    expect(
      await screen.findByTestId("admin-order-cancelamento")
    ).toHaveTextContent(`${texto} em 20/12/2026 às`);
    expect(screen.queryByTestId("admin-order-prazo")).not.toBeInTheDocument();
  });
});
