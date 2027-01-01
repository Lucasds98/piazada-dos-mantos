import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import OrderDetail from "./OrderDetail";

import {
  getOrder,
  getOrderNotification,
  resendOrderNotification,
} from "../../../api/orders";

jest.mock("../../../api/orders", () => ({
  getOrder: jest.fn(),
  getOrderNotification: jest.fn(),
  resendOrderNotification: jest.fn(),
}));

const item = (modoVenda) => ({
  id: 1,
  nomeProduto: "Camisa",
  variante: "Torcedor",
  tamanho: "G",
  quantidade: 1,
  precoUnitario: 100,
  subtotal: 100,
  modoVenda,
});

const pedido = (modoVenda, pagamento = "PAID") => ({
  id: 5,
  codigo: "PZM-20261230-A1B2",
  status: "PAID",
  subtotal: 100,
  desconto: 0,
  frete: 0,
  total: 100,
  itens: [item(modoVenda)],
  historico: [],
  entrega: {},
  acompanhamento: { codigo: "PIAZADA#ABC123", eventos: [], proximo: null },
  acoes: { statusPermitidos: [] },
  pagamento: { id: 7, metodo: "PIX", status: pagamento, valor: 100 },
  createdAt: "2026-12-30T09:00:00.000Z",
});

const tentativa = (extra = {}) => ({
  id: 1,
  origem: "AUTOMATICA",
  usuario: null,
  resultado: "INCERTO",
  erroCodigo: "SMTP_INCERTO",
  erro: "O servidor de e-mail não confirmou o envio.",
  createdAt: "2026-12-30T09:01:00.000Z",
  ...extra,
});

const resposta = (extra = {}, geral = {}) => ({
  ativo: true,
  configurado: true,
  destinatario: "a•••@teste.invalid",
  aviso: {
    id: 3,
    status: "INCERTO",
    erro: "O servidor de e-mail não confirmou o envio.",
    proximaTentativaEm: null,
    enviadoEm: null,
    podeReenviar: true,
    tentativas: [tentativa()],
    ...extra,
  },
  ...geral,
});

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

afterEach(() => console.error.mockRestore());

describe("Admin — aviso de encomenda no detalhe do pedido", () => {
  it.each([
    ["só pronta entrega", pedido("PRONTA_ENTREGA")],
    ["não pago", pedido("SOB_ENCOMENDA", "PENDING")],
  ])("%s: não mostra nem consulta o aviso", async (_nome, order) => {
    renderDetail(order);

    await screen.findByText("Pedido PZM-20261230-A1B2");
    expect(screen.queryByText("Aviso de encomenda")).not.toBeInTheDocument();
    expect(getOrderNotification).not.toHaveBeenCalled();
  });

  it("incerto: orienta conferir e reenvia só depois de confirmar", async () => {
    getOrderNotification.mockResolvedValue(resposta());
    resendOrderNotification.mockResolvedValue(
      resposta({
        status: "PENDENTE",
        erro: null,
        podeReenviar: false,
        tentativas: [
          tentativa(),
          tentativa({
            id: 2,
            origem: "MANUAL",
            usuario: "admin@teste.local",
            resultado: "AGUARDANDO",
            erro: null,
            erroCodigo: null,
          }),
        ],
      })
    );
    renderDetail(pedido("SOB_ENCOMENDA"));

    expect(await screen.findByText("Incerto")).toBeInTheDocument();
    expect(
      screen.getByText(/O sistema não repete sozinho/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reenviar aviso" }));
    expect(resendOrderNotification).not.toHaveBeenCalled();
    expect(
      screen.getByText(/você receberá o e-mail repetido/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reenviar" }));
    await waitFor(() =>
      expect(resendOrderNotification).toHaveBeenCalledWith(5)
    );

    const historico = await screen.findByRole("list", {
      name: "Histórico de envios",
    });
    expect(
      await within(historico).findByText(
        "Reenvio pedido por: admin@teste.local"
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reenviar aviso" })
    ).not.toBeInTheDocument();
  });

  it("falha definitiva: mostra o motivo e permite reenviar", async () => {
    getOrderNotification.mockResolvedValue(
      resposta({
        status: "FALHA",
        erro: "O servidor de e-mail recusou o envio.",
        tentativas: [
          tentativa({
            resultado: "FALHA_DEFINITIVA",
            erro: null,
            erroCodigo: null,
          }),
        ],
      })
    );
    renderDetail(pedido("SOB_ENCOMENDA"));

    expect(await screen.findByText("Falhou")).toBeInTheDocument();
    expect(
      screen.getByText("O servidor de e-mail recusou o envio.")
    ).toBeInTheDocument();
    expect(screen.getByText("Falha definitiva")).toBeInTheDocument();
    expect(screen.getByText(/O sistema parou de tentar/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reenviar aviso" })
    ).toBeEnabled();
  });

  it("já enviado: o reenvio avisa que o e-mail será repetido", async () => {
    getOrderNotification.mockResolvedValue(
      resposta({ status: "ENVIADO", erro: null, tentativas: [] })
    );
    renderDetail(pedido("SOB_ENCOMENDA"));

    expect(await screen.findByText("Enviado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reenviar aviso" }));
    expect(screen.getByText(/Este aviso já foi enviado/)).toBeInTheDocument();
    expect(resendOrderNotification).not.toHaveBeenCalled();
  });

  it("desativado e sem avisos: informa, sem botão de reenvio", async () => {
    getOrderNotification.mockResolvedValue(
      resposta({}, { ativo: false, aviso: null })
    );
    renderDetail(pedido("SOB_ENCOMENDA"));

    expect(
      await screen.findByText("Os avisos por e-mail estão desativados.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Nenhum aviso foi gerado para este pedido.")
    ).toBeInTheDocument();
  });

  it("erro ao carregar o aviso não derruba o pedido", async () => {
    getOrderNotification.mockRejectedValue({ response: { status: 500 } });
    renderDetail(pedido("SOB_ENCOMENDA"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível concluir a ação agora."
    );
    expect(screen.getByText("Pedido PZM-20261230-A1B2")).toBeInTheDocument();
  });
});
