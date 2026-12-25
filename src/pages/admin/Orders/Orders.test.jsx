import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import Orders from "./index";

import { getOrders } from "../../../api/orders";

jest.mock("../../../api/orders", () => ({ getOrders: jest.fn() }));

const FILTROS = {
  status: [
    { value: "PENDING", label: "Pendente" },
    { value: "CANCELED", label: "Cancelado" },
  ],
  etapas: [
    { value: "COMPRA_CONFIRMADA", label: "Compra confirmada" },
    { value: "EM_PRODUCAO", label: "Em produção" },
  ],
};

function pedido(id, overrides = {}) {
  return {
    id,
    codigo: `PZM-20261219-${String(id).padStart(4, "0")}`,
    status: "PENDING",
    cliente: { id: 265, nome: "Cliente Teste", email: "c@teste.invalid" },
    total: 169.99,
    quantidadeItens: 1,
    itens: [],
    entrega: { cidade: "Pinhais", estado: "PR" },
    pagamento: { metodo: "PIX", status: "PENDING" },
    codigoAcompanhamento: `PIAZADA#${id}`,
    acompanhamentoAtual: null,
    temRastreio: false,
    createdAt: "2026-12-19T10:00:00.000Z",
    ...overrides,
  };
}

function resposta({
  items = [pedido(1)],
  total,
  pagina = 1,
  totalPaginas = 1,
  atencaoPagamentoTotal = 0,
} = {}) {
  return {
    items,
    total: total ?? items.length,
    pagina,
    porPagina: 20,
    totalPaginas,
    filtros: FILTROS,
    atencaoPagamentoTotal,
  };
}

const ultimaConsulta = () => getOrders.mock.calls.at(-1)[0];

function renderOrders() {
  return render(
    <MemoryRouter>
      <Orders />
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  getOrders.mockResolvedValue(resposta());
});

afterEach(() => {
  console.error.mockRestore();
});

describe("Admin — lista de pedidos (filtros e paginação no backend)", () => {
  it("primeira consulta: página 1, 20 por página, sem filtros", async () => {
    renderOrders();

    expect(await screen.findByText("PZM-20261219-0001")).toBeInTheDocument();
    expect(getOrders).toHaveBeenCalledTimes(1);
    expect(ultimaConsulta()).toEqual({
      pagina: 1,
      porPagina: 20,
      status: "",
      etapa: "",
      busca: "",
      atencaoPagamento: "",
    });
    // Sem pendências: nenhum aviso
    expect(
      screen.queryByTestId("admin-orders-atencao-pagamento")
    ).not.toBeInTheDocument();
  });

  it("pagamentos que exigem tratamento manual: aviso com total e atalho para o filtro", async () => {
    getOrders.mockResolvedValue(
      resposta({
        items: [pedido(1, { status: "CANCELED", atencaoPagamento: true })],
        atencaoPagamentoTotal: 2,
      })
    );
    renderOrders();

    const aviso = await screen.findByTestId("admin-orders-atencao-pagamento");
    expect(aviso).toHaveTextContent(
      "2 pedidos com pagamento que requerem tratamento manual."
    );
    // Selo na linha do pedido
    expect(screen.getByText("Requer atenção")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Ver pedidos" }));

    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({
        atencaoPagamento: "true",
        pagina: 1,
      })
    );
    // Filtro aplicado: o atalho some e o seletor mostra a opção
    expect(
      screen.queryByRole("button", { name: "Ver pedidos" })
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Filtrar por pagamento")).toHaveValue("true");
  });

  it("filtro de pagamento pelo seletor; limpar filtros o remove", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por pagamento"),
      "true"
    );
    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({ atencaoPagamento: "true" })
    );

    getOrders.mockResolvedValue(resposta({ items: [] }));
    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por status"),
      "CANCELED"
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Limpar filtros" })
    );

    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({
        atencaoPagamento: "",
        status: "",
      })
    );
  });

  it("opções de status e etapa vêm do backend", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    const status = screen.getByLabelText("Filtrar por status");
    const etapa = screen.getByLabelText("Filtrar por etapa");

    expect([...status.options].map((option) => option.textContent)).toEqual([
      "Todos os status",
      "Pendente",
      "Cancelado",
    ]);
    expect([...etapa.options].map((option) => option.value)).toEqual([
      "",
      "COMPRA_CONFIRMADA",
      "EM_PRODUCAO",
    ]);
  });

  it("filtro de status consulta o backend e volta para a página 1", async () => {
    getOrders.mockResolvedValue(
      resposta({ total: 45, pagina: 1, totalPaginas: 3 })
    );
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    await userEvent.click(screen.getByRole("button", { name: "2" }));
    await waitFor(() => expect(ultimaConsulta().pagina).toBe(2));

    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por status"),
      "CANCELED"
    );

    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({
        status: "CANCELED",
        pagina: 1,
      })
    );
  });

  it("filtro de etapa repassado ao backend", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por etapa"),
      "EM_PRODUCAO"
    );

    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({ etapa: "EM_PRODUCAO" })
    );
  });

  it("busca: uma consulta depois de parar de digitar (texto aparado)", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");
    const antes = getOrders.mock.calls.length;

    await userEvent.type(
      screen.getByPlaceholderText("Pedido, PIAZADA# ou cliente..."),
      "  cliente "
    );

    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({ busca: "cliente", pagina: 1 })
    );
    // Digitação não dispara uma consulta por tecla
    expect(getOrders.mock.calls.length - antes).toBe(1);
  });

  it("paginação: total e página atual; trocar de página consulta a página", async () => {
    getOrders.mockResolvedValue(
      resposta({ total: 45, pagina: 1, totalPaginas: 3 })
    );
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    expect(screen.getByText("45 pedidos · página 1 de 3")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "3" }));

    await waitFor(() => expect(ultimaConsulta().pagina).toBe(3));
  });

  it("filtro sem resultado: mensagem e limpar filtros", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    getOrders.mockResolvedValue(resposta({ items: [], total: 0 }));
    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por status"),
      "CANCELED"
    );

    expect(
      await screen.findByText("Nenhum pedido encontrado com esses filtros.")
    ).toBeInTheDocument();

    getOrders.mockResolvedValue(resposta());
    await userEvent.click(
      screen.getByRole("button", { name: "Limpar filtros" })
    );

    await waitFor(() =>
      expect(ultimaConsulta()).toMatchObject({
        status: "",
        etapa: "",
        busca: "",
      })
    );
  });

  it("loja sem pedidos: estado vazio próprio", async () => {
    getOrders.mockResolvedValue(resposta({ items: [], total: 0 }));
    renderOrders();

    expect(await screen.findByText("Nenhum pedido ainda.")).toBeInTheDocument();
  });

  it("erro 403: mensagem de falha sem quebrar a página", async () => {
    const erro = new Error("403");
    erro.response = { status: 403, data: {} };
    getOrders.mockRejectedValue(erro);
    renderOrders();

    await waitFor(() =>
      expect(screen.queryByText("PZM-20261219-0001")).not.toBeInTheDocument()
    );
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      "Pedidos"
    );
  });
});

function adiado() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const skeletonPedidos = () => screen.queryByText("Carregando pedidos...");

describe("Admin — lista de pedidos: skeleton e atualização", () => {
  it("1º carregamento: mesmo skeleton (4 barras), agora anunciado (role=status)", async () => {
    const primeira = adiado();
    getOrders.mockReturnValueOnce(primeira.promise);

    renderOrders();

    const regiao = screen
      .getByText("Carregando pedidos...")
      .closest("[role=status]");
    expect(regiao).toHaveClass("admin-orders-skeleton");
    expect(regiao).toHaveAttribute("aria-busy", "true");
    expect(regiao.querySelectorAll(".mantos-skeleton")).toHaveLength(4);

    await act(async () => {
      primeira.resolve(resposta());
    });

    expect(skeletonPedidos()).not.toBeInTheDocument();
    expect(screen.getByText("PZM-20261219-0001")).toBeInTheDocument();
  });

  it("trocar de página: skeleton no lugar da tabela; filtros, contagem e paginação ficam", async () => {
    getOrders.mockResolvedValue(
      resposta({ total: 45, pagina: 1, totalPaginas: 3 })
    );
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    const proxima = adiado();
    getOrders.mockReturnValueOnce(proxima.promise);
    await userEvent.click(screen.getByRole("button", { name: "2" }));

    expect(
      await screen.findByText("Carregando pedidos...")
    ).toBeInTheDocument();
    expect(screen.queryByText("PZM-20261219-0001")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Filtrar por status")).toBeInTheDocument();
    expect(screen.getByText(/45 pedidos/)).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Paginação" })
    ).toBeInTheDocument();

    await act(async () => {
      proxima.resolve(
        resposta({
          items: [pedido(21)],
          total: 45,
          pagina: 2,
          totalPaginas: 3,
        })
      );
    });

    expect(skeletonPedidos()).not.toBeInTheDocument();
    expect(screen.getByText("PZM-20261219-0021")).toBeInTheDocument();
  });

  it("alterar filtro: skeleton até a resposta", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    const filtrada = adiado();
    getOrders.mockReturnValueOnce(filtrada.promise);
    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por status"),
      "CANCELED"
    );

    expect(
      await screen.findByText("Carregando pedidos...")
    ).toBeInTheDocument();

    await act(async () => {
      filtrada.resolve(
        resposta({ items: [pedido(7, { status: "CANCELED" })] })
      );
    });
    expect(skeletonPedidos()).not.toBeInTheDocument();
    expect(screen.getByText("PZM-20261219-0007")).toBeInTheDocument();
  });

  it("resposta atrasada de um filtro antigo é descartada", async () => {
    renderOrders();
    await screen.findByText("PZM-20261219-0001");

    const antiga = adiado();
    getOrders.mockReturnValueOnce(antiga.promise);
    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por status"),
      "PENDING"
    );
    await screen.findByText("Carregando pedidos...");

    getOrders.mockResolvedValueOnce(
      resposta({ items: [pedido(9, { status: "CANCELED" })] })
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Filtrar por status"),
      "CANCELED"
    );
    expect(await screen.findByText("PZM-20261219-0009")).toBeInTheDocument();

    await act(async () => {
      antiga.resolve(resposta({ items: [pedido(3)] }));
    });

    expect(screen.getByText("PZM-20261219-0009")).toBeInTheDocument();
    expect(screen.queryByText("PZM-20261219-0003")).not.toBeInTheDocument();
  });

  it("erro de rede: mensagem sem skeleton e 'Tentar novamente' recarrega", async () => {
    getOrders.mockRejectedValueOnce(new Error("Network Error"));
    renderOrders();

    const botao = await screen.findByRole("button", {
      name: "Tentar novamente",
    });
    expect(skeletonPedidos()).not.toBeInTheDocument();

    await userEvent.click(botao);
    expect(await screen.findByText("PZM-20261219-0001")).toBeInTheDocument();
  });

  it("vazio: mensagem própria, sem skeleton", async () => {
    getOrders.mockResolvedValue(resposta({ items: [], total: 0 }));
    renderOrders();

    expect(await screen.findByText("Nenhum pedido ainda.")).toBeInTheDocument();
    expect(skeletonPedidos()).not.toBeInTheDocument();
  });
});
