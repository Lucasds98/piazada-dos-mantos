import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Pedidos from "./Pedidos";

import { getOrders } from "../../api/orders";

jest.mock("../../api/orders", () => ({
  getOrders: jest.fn(),
}));

const BASE = {
  total: 110,
  quantidadeItens: 1,
  itens: [],
  entrega: { cidade: "Pinhais", estado: "PR" },
  pagamento: { metodo: "PIX", status: "PENDING" },
  expiraEm: null,
  canceladoEm: null,
  motivoCancelamento: null,
  codigoAcompanhamento: "PIAZADA#AAA111",
  // Gravada pelo backend já na criação do pedido
  acompanhamentoAtual: {
    evento: "COMPRA_CONFIRMADA",
    rotulo: "Compra confirmada",
  },
  createdAt: "2026-12-21T12:00:00.000Z",
};

const pedido = (id, extra) => ({
  ...BASE,
  id,
  codigo: `PZM-${id}`,
  ...extra,
});

const PEDIDOS = [
  pedido(1, { status: "PENDING" }),
  pedido(2, { status: "WAITING_PAYMENT" }),
  pedido(3, { status: "PAID" }),
  pedido(4, { status: "PROCESSING" }),
  pedido(5, { status: "SHIPPED" }),
  pedido(6, { status: "DELIVERED" }),
  pedido(7, { status: "CANCELED", motivoCancelamento: "MANUAL" }),
  pedido(8, { status: "CANCELED", motivoCancelamento: "CLIENTE" }),
  pedido(9, { status: "CANCELED", motivoCancelamento: "EXPIRACAO" }),
];

// [id, selo, etapa]
const ESPERADO = [
  [1, "Pendente", "Aguardando pagamento"],
  [2, "Aguardando pagamento", "Aguardando pagamento"],
  [3, "Pago", "Compra confirmada"],
  [4, "Em preparação", "Compra confirmada"],
  [5, "Enviado", "Compra confirmada"],
  [6, "Entregue", "Compra confirmada"],
  [7, "Cancelado", "Cancelado pela loja"],
  [8, "Cancelado", "Cancelado por você"],
  [9, "Expirado", "Prazo de pagamento encerrado"],
];

beforeEach(() => {
  jest.clearAllMocks();
  getOrders.mockResolvedValue({ items: PEDIDOS, total: PEDIDOS.length });
});

describe("Meus pedidos — status e etapa coerentes", () => {
  it.each(ESPERADO)("pedido %i: selo %s, etapa %s", async (id, selo, etapa) => {
    render(
      <MemoryRouter>
        <Pedidos />
      </MemoryRouter>
    );

    const card = await screen.findByRole("link", {
      name: new RegExp(`^Pedido PZM-${id}, `),
    });

    expect(card).toHaveAccessibleName(
      new RegExp(`^Pedido PZM-${id}, ${selo}, `)
    );
    expect(within(card).getAllByText(selo).length).toBeGreaterThan(0);
    expect(within(card).getByTestId("pedidos-card-etapa")).toHaveTextContent(
      etapa
    );
  });

  it("expirado se distingue de cancelamento manual e pelo cliente", async () => {
    render(
      <MemoryRouter>
        <Pedidos />
      </MemoryRouter>
    );

    const expirado = await screen.findByRole("link", {
      name: /^Pedido PZM-9,/,
    });
    const manual = screen.getByRole("link", { name: /^Pedido PZM-7,/ });

    expect(expirado).toHaveAccessibleName(/Expirado/);
    expect(manual).toHaveAccessibleName(/Cancelado/);
    expect(
      within(expirado).queryByText("Compra confirmada")
    ).not.toBeInTheDocument();
  });
});

describe("Meus pedidos — imagens dos itens (histórico do pedido)", () => {
  const R2 =
    "https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg";
  const ANTIGA = "/images/pais/liga/time/pasta/variants/7/00.jpg";

  it("mostra a imagem gravada no pedido: R2 ou caminho antigo; sem imagem, caixa vazia", async () => {
    getOrders.mockResolvedValue({
      items: [
        pedido(1, {
          status: "PAID",
          quantidadeItens: 3,
          itens: [
            { id: 11, imagem: R2 },
            { id: 12, imagem: ANTIGA },
            { id: 13, imagem: null },
          ],
        }),
      ],
      total: 1,
    });

    render(
      <MemoryRouter>
        <Pedidos />
      </MemoryRouter>
    );

    await screen.findByText("PZM-1");

    // Miniaturas decorativas (alt vazio, dentro de aria-hidden): papel
    // "presentation"; o item sem imagem não gera <img>
    const fontes = screen
      .getAllByRole("presentation", { hidden: true })
      .map((img) => img.getAttribute("src"));

    expect(fontes).toEqual([R2, ANTIGA]);
  });
});
