import {
  calcularIntervalo,
  ehVenda,
  evolucaoVendas,
  maisVendidos,
  paraDataISO,
  resumirEstoque,
  resumirPeriodo,
  topoDoEixo,
  validarDatas,
  variacao,
} from "./dashboard";

const HOJE = new Date(2026, 11, 28, 15, 0);

let id = 0;
const pedido = (dados = {}) => ({
  id: ++id,
  status: "PAID",
  total: 100,
  pagamento: { status: "PAID" },
  itens: [],
  createdAt: new Date(2026, 11, 28, 10).toISOString(),
  ...dados,
});
const em = (mes, dia, hora = 12) =>
  new Date(2026, mes - 1, dia, hora).toISOString();

describe("calcularIntervalo", () => {
  test("7 dias inclui hoje e compara com os 7 anteriores", () => {
    const { inicio, fim, anterior, dias } = calcularIntervalo(
      { periodo: "7d" },
      HOJE
    );

    expect([inicio, fim, anterior].map(paraDataISO)).toEqual([
      "2026-12-22",
      "2026-12-29",
      "2026-12-15",
    ]);
    expect(dias).toBe(7);
  });

  test("personalizado inclui o dia final inteiro", () => {
    const { inicio, fim, anterior, dias } = calcularIntervalo(
      { periodo: "personalizado", de: "2026-12-01", ate: "2026-12-10" },
      HOJE
    );

    expect([inicio, fim, anterior].map(paraDataISO)).toEqual([
      "2026-12-01",
      "2026-12-11",
      "2026-11-21",
    ]);
    expect(dias).toBe(10);
  });

  test("tudo não tem início nem comparação", () => {
    expect(calcularIntervalo({ periodo: "tudo" }, HOJE)).toMatchObject({
      inicio: null,
      anterior: null,
    });
  });

  test.each([
    { periodo: "xyz" },
    { periodo: "personalizado", de: "2026-02-31", ate: "2026-12-10" },
    { periodo: "personalizado" },
  ])("endereço inválido volta ao padrão: %j", (params) => {
    expect(calcularIntervalo(params, HOJE).periodo).toBe("30d");
  });
});

test.each([
  ["2026-12-01", "2026-12-28", null],
  ["", "2026-12-28", "Informe as duas datas."],
  ["0002-12-01", "2026-12-28", "A data inicial é antiga demais."],
  ["2026-12-10", "2026-12-01", "A data inicial deve vir antes da final."],
  ["2026-12-01", "2026-12-29", "A data final não pode ser futura."],
])("validarDatas(%s, %s)", (de, ate, esperado) => {
  expect(validarDatas(de, ate, HOJE)).toBe(esperado);
});

test("só pagamento confirmado em pedido ativo é venda", () => {
  expect(ehVenda(pedido())).toBe(true);
  expect(ehVenda(pedido({ status: "DELIVERED" }))).toBe(true);
  expect(ehVenda(pedido({ pagamento: { status: "PENDING" } }))).toBe(false);
  expect(ehVenda(pedido({ pagamento: null }))).toBe(false);
  expect(ehVenda(pedido({ status: "CANCELED" }))).toBe(false);
  expect(ehVenda(pedido({ status: "REFUNDED" }))).toBe(false);
});

test("resumo separa período atual, anterior e situação dos pedidos", () => {
  const intervalo = calcularIntervalo({ periodo: "7d" }, HOJE);
  const { atual, anterior } = resumirPeriodo(
    [
      pedido({ total: 0.1 }),
      pedido({ total: 0.2, createdAt: em(12, 22, 0) }),
      pedido({ status: "WAITING_PAYMENT", pagamento: { status: "PENDING" } }),
      pedido({ status: "CANCELED" }),
      pedido({ total: 50, createdAt: em(12, 21, 23) }),
      pedido({ createdAt: em(12, 14, 23) }),
      pedido({ createdAt: "inválida" }),
    ],
    intervalo
  );

  expect(atual).toEqual({
    faturamento: 0.3,
    pedidos: 4,
    vendas: 2,
    ticketMedio: 0.15,
    aguardando: 1,
    encerrados: 1,
    pagosEncerrados: 1,
  });
  expect(anterior).toMatchObject({ faturamento: 50, pedidos: 1 });
});

test("sem venda não há ticket médio nem variação", () => {
  const { atual } = resumirPeriodo(
    [],
    calcularIntervalo({ periodo: "hoje" }, HOJE)
  );

  expect(atual.faturamento).toBe(0);
  expect(atual.ticketMedio).toBeNull();
  expect(variacao(null, 10)).toBeNull();
  expect(variacao(10, 0)).toBeNull();
  expect(variacao(150, 100)).toBe(50);
});

describe("evolucaoVendas", () => {
  const evolucao = (periodo, pedidos, extra) =>
    evolucaoVendas(pedidos, calcularIntervalo({ periodo, ...extra }, HOJE));

  test.each([
    ["hoje", "hora", 24],
    ["7d", "dia", 7],
    ["30d", "dia", 30],
    ["90d", "semana", 13],
  ])("%s é dividido por %s", (periodo, unidade, quantidade) => {
    const resultado = evolucao(periodo, [pedido()]);

    expect(resultado.unidade).toBe(unidade);
    expect(resultado.pontos).toHaveLength(quantidade);
  });

  test.each(["hoje", "7d", "90d", "tudo"])(
    "%s: a soma das faixas é o faturamento do período",
    (periodo) => {
      const pedidos = [
        pedido({ total: 10.1 }),
        pedido({ total: 20.2, createdAt: em(12, 25) }),
        pedido({ total: 30.3, createdAt: em(10, 1) }),
        pedido({ total: 40.4, createdAt: em(2, 10) }),
        pedido({ total: 99, status: "CANCELED" }),
      ];
      const intervalo = calcularIntervalo({ periodo }, HOJE);
      const { pontos } = evolucaoVendas(pedidos, intervalo);
      const soma = pontos.reduce((total, item) => total + item.faturamento, 0);

      expect(soma).toBeCloseTo(
        resumirPeriodo(pedidos, intervalo).atual.faturamento,
        2
      );
    }
  );

  test("a semana incompleta fica no começo", () => {
    const { pontos } = evolucao("90d", []);

    expect(pontos[0].titulo).toBe("30/09 a 05/10");
    expect(pontos[12].titulo).toBe("22/12 a 28/12");
  });

  test("tudo começa no primeiro pedido e, em um ano, vai por mês", () => {
    const { unidade, pontos } = evolucao("tudo", [
      pedido(),
      pedido({ createdAt: em(2, 10) }),
    ]);

    expect(unidade).toBe("mês");
    expect(pontos[0].titulo).toBe("02/2026");
    expect(pontos).toHaveLength(11);
    expect(evolucao("tudo", []).pontos).toEqual([]);
  });
});

test("mais vendidos somam unidades por nome, só de vendas do período", () => {
  const item = (nomeProduto, quantidade, imagem = null) => ({
    nomeProduto,
    quantidade,
    imagem,
  });
  const resultado = maisVendidos(
    [
      pedido({ itens: [item("B", 1), item("A", 2)] }),
      pedido({ itens: [item("A", 1, "/a.webp")] }),
      pedido({ status: "CANCELED", itens: [item("A", 9)] }),
      pedido({ createdAt: em(11, 1), itens: [item("A", 9)] }),
    ],
    calcularIntervalo({ periodo: "7d" }, HOJE),
    1
  );

  expect(resultado).toEqual({
    unidades: 4,
    produtos: 2,
    itens: [{ nome: "A", unidades: 3, imagem: "/a.webp" }],
  });
});

test("estoque separa esgotado, baixo e zerado sob encomenda", () => {
  const linha = (disponivel, modo) => ({ disponivel, modo });
  const { esgotados, baixos, encomenda, total } = resumirEstoque([
    linha(0, "ESGOTADO"),
    linha(0, "SOB_ENCOMENDA"),
    linha(3, "PRONTA_ENTREGA"),
    linha(1, "PRONTA_ENTREGA"),
    linha(4, "PRONTA_ENTREGA"),
  ]);

  expect(total).toBe(5);
  expect(esgotados).toHaveLength(1);
  expect(encomenda).toHaveLength(1);
  expect(baixos.map((item) => item.disponivel)).toEqual([1, 3]);
});

test.each([
  [0, 4],
  [3, 4],
  [399.9, 400],
  [401, 800],
  [1700, 2000],
  [0.3, 0.4],
])("topoDoEixo(%s) = %s", (maximo, esperado) => {
  expect(topoDoEixo(maximo)).toBeCloseTo(esperado, 6);
});
