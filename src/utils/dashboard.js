// Indicadores do Dashboard, calculados só com o que GET /orders e GET /stock
// devolvem. As contas de dinheiro são feitas em centavos.

export const PERIODOS = [
  { value: "hoje", label: "Hoje", dias: 1 },
  { value: "7d", label: "7 dias", dias: 7 },
  { value: "30d", label: "30 dias", dias: 30 },
  { value: "90d", label: "90 dias", dias: 90 },
  { value: "tudo", label: "Tudo" },
  { value: "personalizado", label: "Personalizado" },
];

export const PERIODO_PADRAO = "30d";

// Disponível entre 1 e este valor = estoque baixo
export const LIMITE_ESTOQUE_BAIXO = 3;

// Antes disto não havia loja: protege contra anos digitados pela metade
export const DATA_MINIMA = "2020-01-01";

const DIA_MS = 24 * 60 * 60 * 1000;

export function inicioDoDia(data) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate());
}

export function somarDias(data, dias) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate() + dias);
}

// Dias de calendário entre dois inícios de dia (arredonda horário de verão)
function diasEntre(inicio, fim) {
  return Math.round((fim - inicio) / DIA_MS);
}

/** Data local em AAAA-MM-DD (o formato do <input type="date">). */
export function paraDataISO(data) {
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");

  return `${data.getFullYear()}-${mes}-${dia}`;
}

/** AAAA-MM-DD → início do dia local, ou null se a data não existir. */
export function lerDataISO(texto) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto ?? "");

  if (!partes) return null;

  const data = new Date(+partes[1], +partes[2] - 1, +partes[3]);

  return paraDataISO(data) === texto ? data : null;
}

/** Mensagem do problema no período digitado, ou null se estiver certo. */
export function validarDatas(de, ate, hoje = new Date()) {
  const inicio = lerDataISO(de);
  const fim = lerDataISO(ate);

  if (!de || !ate) return "Informe as duas datas.";
  if (de < DATA_MINIMA) return "A data inicial é antiga demais.";
  if (!inicio || !fim) return "Informe datas válidas.";
  if (inicio > fim) return "A data inicial deve vir antes da final.";
  if (ate > paraDataISO(hoje)) return "A data final não pode ser futura.";

  return null;
}

/**
 * Intervalo do período: [inicio, fim), em dias locais, e o início do período
 * anterior de mesma duração (usado na comparação). "Tudo" não tem início nem
 * comparação. Parâmetros inválidos caem no período padrão.
 */
export function calcularIntervalo({ periodo, de, ate }, hoje = new Date()) {
  const amanha = somarDias(hoje, 1);

  if (periodo === "tudo") {
    return { periodo, inicio: null, fim: amanha, dias: null, anterior: null };
  }

  if (periodo === "personalizado" && !validarDatas(de, ate, hoje)) {
    const inicio = lerDataISO(de);
    const fim = somarDias(lerDataISO(ate), 1);
    const dias = diasEntre(inicio, fim);

    return { periodo, inicio, fim, dias, anterior: somarDias(inicio, -dias) };
  }

  const opcao =
    PERIODOS.find((item) => item.value === periodo && item.dias) ??
    PERIODOS.find((item) => item.value === PERIODO_PADRAO);
  const inicio = somarDias(amanha, -opcao.dias);

  return {
    periodo: opcao.value,
    inicio,
    fim: amanha,
    dias: opcao.dias,
    anterior: somarDias(inicio, -opcao.dias),
  };
}

const ENCERRADOS = ["CANCELED", "REFUNDED"];

/** Venda = pagamento confirmado em pedido não cancelado nem reembolsado. */
export function ehVenda(pedido) {
  return (
    pedido?.pagamento?.status === "PAID" && !ENCERRADOS.includes(pedido.status)
  );
}

function centavos(valor) {
  return Math.round((Number(valor) || 0) * 100);
}

function noIntervalo(pedido, inicio, fim) {
  const data = new Date(pedido.createdAt).getTime();

  return (
    Number.isFinite(data) &&
    (!inicio || data >= inicio.getTime()) &&
    data < fim.getTime()
  );
}

/** Totais de uma lista de pedidos (valores em reais). */
export function resumirPedidos(pedidos) {
  const vendas = pedidos.filter(ehVenda);
  const encerrados = pedidos.filter((item) => ENCERRADOS.includes(item.status));
  const total = vendas.reduce((soma, item) => soma + centavos(item.total), 0);

  return {
    faturamento: total / 100,
    pedidos: pedidos.length,
    vendas: vendas.length,
    // Sem venda não existe média (não é zero)
    ticketMedio: vendas.length ? total / vendas.length / 100 : null,
    aguardando: pedidos.length - vendas.length - encerrados.length,
    encerrados: encerrados.length,
    pagosEncerrados: encerrados.filter(
      (item) => item.pagamento?.status === "PAID"
    ).length,
  };
}

/** Resumo do período e do período anterior (null quando não há). */
export function resumirPeriodo(pedidos, { inicio, fim, anterior }) {
  return {
    atual: resumirPedidos(
      pedidos.filter((item) => noIntervalo(item, inicio, fim))
    ),
    anterior: anterior
      ? resumirPedidos(
          pedidos.filter((item) => noIntervalo(item, anterior, inicio))
        )
      : null,
  };
}

/** Variação em %, ou null quando não há base de comparação. */
export function variacao(atual, anterior) {
  if (!anterior || atual === null || atual === undefined) return null;

  return ((atual - anterior) / anterior) * 100;
}

const doisDigitos = (numero) => String(numero).padStart(2, "0");
const diaMes = (data) =>
  `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}`;

function montarFaixas(inicio, fim) {
  const dias = diasEntre(inicio, fim);
  const faixas = [];

  if (dias <= 1) {
    for (let hora = 0; hora < 24; hora += 1) {
      const data = new Date(inicio);
      const proxima = new Date(inicio);

      data.setHours(hora);
      proxima.setHours(hora + 1);
      faixas.push({
        inicio: data,
        fim: proxima,
        rotulo: `${hora}h`,
        titulo: `${diaMes(inicio)}, das ${hora}h às ${hora + 1}h`,
      });
    }

    return { unidade: "hora", faixas };
  }

  if (dias <= 31) {
    for (let dia = inicio; dia < fim; dia = somarDias(dia, 1)) {
      faixas.push({
        inicio: dia,
        fim: somarDias(dia, 1),
        rotulo: diaMes(dia),
        titulo: diaMes(dia),
      });
    }

    return { unidade: "dia", faixas };
  }

  if (dias <= 182) {
    // De trás para frente: a semana incompleta fica no começo do gráfico, e
    // não no fim, onde pareceria uma queda
    for (let ate = fim; ate > inicio; ate = somarDias(ate, -7)) {
      const de = somarDias(ate, -7) > inicio ? somarDias(ate, -7) : inicio;

      faixas.unshift({
        inicio: de,
        fim: ate,
        rotulo: diaMes(de),
        titulo: `${diaMes(de)} a ${diaMes(somarDias(ate, -1))}`,
      });
    }

    return { unidade: "semana", faixas };
  }

  for (let de = inicio; de < fim; ) {
    const proximo = new Date(de.getFullYear(), de.getMonth() + 1, 1);
    const ate = proximo < fim ? proximo : fim;
    const nome = `${doisDigitos(de.getMonth() + 1)}/${de.getFullYear()}`;

    faixas.push({ inicio: de, fim: ate, rotulo: nome, titulo: nome });
    de = ate;
  }

  return { unidade: "mês", faixas };
}

/**
 * Faturamento e vendas por hora, dia, semana ou mês, conforme a duração.
 * Em "Tudo", começa no primeiro pedido.
 */
export function evolucaoVendas(pedidos, { inicio, fim }) {
  const datas = pedidos
    .map((item) => new Date(item.createdAt).getTime())
    .filter((data) => Number.isFinite(data) && data < fim.getTime());

  if (!inicio && !datas.length) return { unidade: "dia", pontos: [] };

  const comeco =
    inicio ??
    inicioDoDia(new Date(datas.reduce((menor, d) => Math.min(menor, d))));
  const { unidade, faixas } = montarFaixas(comeco, fim);
  const vendas = pedidos.filter(ehVenda);

  return {
    unidade,
    pontos: faixas.map((faixa) => {
      const daFaixa = vendas.filter((item) =>
        noIntervalo(item, faixa.inicio, faixa.fim)
      );

      return {
        chave: faixa.inicio.getTime(),
        rotulo: faixa.rotulo,
        titulo: faixa.titulo,
        vendas: daFaixa.length,
        faturamento:
          daFaixa.reduce((soma, item) => soma + centavos(item.total), 0) / 100,
      };
    }),
  };
}

/**
 * Produtos por unidades vendidas. A lista de pedidos não traz o id do produto
 * nem o preço do item: o agrupamento é pelo nome gravado no pedido.
 */
export function maisVendidos(pedidos, { inicio, fim }, limite = 6) {
  const produtos = new Map();

  for (const pedido of pedidos) {
    if (!ehVenda(pedido) || !noIntervalo(pedido, inicio, fim)) continue;

    for (const item of pedido.itens ?? []) {
      const nome = item.nomeProduto?.trim();

      if (!nome) continue;

      const atual = produtos.get(nome) ?? { nome, unidades: 0, imagem: null };

      atual.unidades += Number(item.quantidade) || 0;
      atual.imagem = atual.imagem ?? item.imagem ?? null;
      produtos.set(nome, atual);
    }
  }

  const lista = [...produtos.values()].sort(
    (a, b) => b.unidades - a.unidades || a.nome.localeCompare(b.nome, "pt-BR")
  );

  return {
    unidades: lista.reduce((soma, item) => soma + item.unidades, 0),
    produtos: lista.length,
    itens: lista.slice(0, limite),
  };
}

/**
 * Tamanhos que pedem atenção. Zerado se divide pelo modo de venda calculado
 * no backend: esgotado não vende; sob encomenda continua à venda.
 */
export function resumirEstoque(linhas) {
  const zerados = linhas.filter((item) => item.disponivel === 0);

  return {
    total: linhas.length,
    esgotados: zerados.filter((item) => item.modo !== "SOB_ENCOMENDA"),
    baixos: linhas
      .filter(
        (item) =>
          item.disponivel >= 1 && item.disponivel <= LIMITE_ESTOQUE_BAIXO
      )
      .sort((a, b) => a.disponivel - b.disponivel),
    encomenda: zerados.filter((item) => item.modo === "SOB_ENCOMENDA"),
  };
}

/** Topo do eixo: um número redondo (1, 2, 2,5 ou 5 × 10ⁿ por divisão). */
export function topoDoEixo(maximo, divisoes = 4) {
  if (!(maximo > 0)) return divisoes;

  const bruto = maximo / divisoes;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].find(
    (fator) => fator * potencia >= bruto - 1e-9
  );

  return passo * potencia * divisoes;
}

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const compacto = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export const formatarNumero = (valor) => numero.format(valor);
export const formatarEixo = (valor) =>
  valor >= 10000 ? compacto.format(valor) : numero.format(valor);
