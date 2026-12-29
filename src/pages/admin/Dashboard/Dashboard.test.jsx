import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { getOrders } from "../../../api/orders";
import { getStock } from "../../../api/stock";
import { paraDataISO, somarDias } from "../../../utils/dashboard";

import AdminDashboard from "./index";

jest.mock("../../../api/orders", () => ({ getOrders: jest.fn() }));
jest.mock("../../../api/stock", () => ({
  getStock: jest.fn(),
  createStockMovement: jest.fn(),
}));

const diasAtras = (dias) => {
  const data = somarDias(new Date(), -dias);

  data.setHours(0, 30);
  return data.toISOString();
};

let id = 0;
const pedido = (dias, total, extra = {}) => ({
  id: ++id,
  status: "PAID",
  total,
  pagamento: { status: "PAID" },
  itens: [{ nomeProduto: "Camisa Teste", quantidade: 2 }],
  createdAt: diasAtras(dias),
  ...extra,
});

const pagina = (items, totalPaginas = 1) => ({ items, totalPaginas });

function abrir(rota = "/admin") {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <AdminDashboard />
    </MemoryRouter>
  );
}

// Cartão pelo título; o espaço do Intl é um espaço rígido
const cartao = (titulo) =>
  screen.getByRole("heading", { name: titulo }).closest("section");
const texto = (elemento) => elemento.textContent.replace(/\u00a0/g, " ");

beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  getOrders.mockReset();
  getStock.mockReset();
  getStock.mockResolvedValue({ items: [], total: 0 });
});

afterEach(() => console.error.mockRestore());

test("mostra os números calculados dos pedidos", async () => {
  getOrders.mockResolvedValue(
    pagina([
      pedido(0, 300),
      pedido(2, 100),
      pedido(3, 999, {
        status: "WAITING_PAYMENT",
        pagamento: { status: "PENDING" },
      }),
      pedido(40, 200),
    ])
  );
  abrir();

  await screen.findByRole("heading", { name: "Faturamento" });

  expect(texto(cartao("Faturamento"))).toContain("R$ 400,00");
  expect(texto(cartao("Faturamento"))).toContain("+100%");
  expect(texto(cartao("Pedidos"))).toContain("Aguardando 1");
  expect(texto(cartao("Ticket médio"))).toContain("R$ 200,00");
  expect(texto(cartao("Produtos mais vendidos"))).toContain("4 un.");
});

test("loja sem pedidos não inventa números", async () => {
  getOrders.mockResolvedValue(pagina([]));
  abrir();

  expect(
    await screen.findByText("Nenhuma venda paga no período.")
  ).toBeInTheDocument();
  expect(texto(cartao("Faturamento"))).toContain("R$ 0,00");
  expect(texto(cartao("Ticket médio"))).toContain("Sem vendas");
  expect(
    screen.getByText("Nenhum produto vendido no período.")
  ).toBeInTheDocument();
});

test("lê só as páginas necessárias e não repete pedidos", async () => {
  const repetido = pedido(1, 50);

  getOrders
    .mockResolvedValueOnce(pagina([pedido(0, 50), repetido], 9))
    .mockResolvedValueOnce(pagina([repetido, pedido(70, 10)], 9));
  abrir();

  await screen.findByRole("heading", { name: "Faturamento" });

  expect(getOrders).toHaveBeenCalledTimes(2);
  expect(getOrders).toHaveBeenLastCalledWith({ pagina: 2, porPagina: 100 });
  expect(texto(cartao("Faturamento"))).toContain("R$ 100,00");
});

test("período menor reaproveita os dados; maior consulta de novo", async () => {
  getOrders.mockResolvedValue(pagina([pedido(0, 10), pedido(20, 90)]));
  abrir();
  await screen.findByRole("heading", { name: "Faturamento" });

  fireEvent.click(screen.getByRole("button", { name: "7 dias" }));
  expect(texto(cartao("Faturamento"))).toContain("R$ 10,00");
  expect(getOrders).toHaveBeenCalledTimes(1);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Tudo" }));
  });
  expect(texto(cartao("Faturamento"))).toContain("R$ 100,00");
  expect(getOrders).toHaveBeenCalledTimes(2);
});

test("datas personalizadas: inválidas avisam e não mudam os números", async () => {
  getOrders.mockResolvedValue(pagina([pedido(0, 10), pedido(5, 90)]));
  abrir();
  await screen.findByRole("heading", { name: "Faturamento" });

  fireEvent.click(screen.getByRole("button", { name: "Personalizado" }));
  fireEvent.change(screen.getByLabelText("De"), {
    target: { value: paraDataISO(new Date()) },
  });
  expect(texto(cartao("Faturamento"))).toContain("R$ 10,00");

  fireEvent.change(screen.getByLabelText("De"), { target: { value: "" } });
  expect(screen.getByRole("alert")).toHaveTextContent("Informe as duas datas.");
  expect(texto(cartao("Faturamento"))).toContain("R$ 10,00");
});

test("falha nos pedidos não esconde o estoque e permite tentar de novo", async () => {
  getOrders.mockRejectedValueOnce(new Error("rede"));
  getStock.mockResolvedValue({
    items: [
      {
        variantSizeId: 1,
        produto: { nome: "Camisa X" },
        variante: { nome: "Torcedor" },
        tamanho: { nome: "M" },
        disponivel: 0,
        modo: "ESGOTADO",
      },
    ],
    total: 1,
  });
  abrir();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Não foi possível carregar os pedidos."
  );
  expect(await screen.findByText("Camisa X")).toBeInTheDocument();

  getOrders.mockResolvedValue(pagina([pedido(0, 10)]));
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(
    await screen.findByRole("heading", { name: "Faturamento" })
  ).toBeInTheDocument();
});

test("falha ao atualizar mantém a última leitura e avisa", async () => {
  getOrders.mockResolvedValueOnce(pagina([pedido(0, 10)]));
  abrir();
  await screen.findByRole("heading", { name: "Faturamento" });

  getOrders.mockRejectedValueOnce(new Error("rede"));
  fireEvent.click(await screen.findByRole("button", { name: "Atualizar" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("última leitura");
  expect(texto(cartao("Faturamento"))).toContain("R$ 10,00");
});

test("gráfico responde às setas e tem os valores em tabela", async () => {
  getOrders.mockResolvedValue(pagina([pedido(0, 10)]));
  abrir("/admin?periodo=7d");

  const grafico = await screen.findByRole("application");

  fireEvent.keyDown(grafico, { key: "ArrowLeft" });
  expect(texto(grafico)).toContain("R$ 10,00, 1 venda");

  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(8);
});
