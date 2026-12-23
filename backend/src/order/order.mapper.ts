import { Prisma } from '@prisma/client';

import { isOpenOrder } from './order-payment-deadline';
import {
  ORDER_STATUS_LABELS,
  allowedAdminStatusTransitions,
} from './order-status.rules';
import {
  currentTrackingEvent,
  resolveTracking,
  trackingClosedReason,
  trackingInfo,
} from './order-tracking';

/** Motivos de tratamento manual do pagamento (visão ADMIN). */
export type PaymentAttentionReason =
  | 'PAGO_EM_PEDIDO_CANCELADO'
  | 'PAGO_EM_PEDIDO_EXPIRADO'
  | 'EXPIRADO_SEM_CONFIRMACAO'
  | 'VALOR_DIVERGENTE'
  | 'PAGAMENTO_EXTRA'
  | 'CONFIRMACAO_REVOGADA'
  | 'OUTRO_ALERTA';

export const PAYMENT_ATTENTION_LABELS: Readonly<
  Record<PaymentAttentionReason, string>
> = {
  PAGO_EM_PEDIDO_CANCELADO:
    'Pagamento confirmado pela InfinitePay em pedido cancelado: estorno manual.',
  PAGO_EM_PEDIDO_EXPIRADO:
    'Pagamento confirmado pela InfinitePay depois da expiração automática do pedido: estorno manual.',
  EXPIRADO_SEM_CONFIRMACAO:
    'Pedido expirado sem conseguir conferir um aviso de pagamento na InfinitePay: conferir no aplicativo.',
  VALOR_DIVERGENTE:
    'Pagamento confirmado com valor diferente do total do pedido (não foi aceito).',
  PAGAMENTO_EXTRA: 'Pagamento em duplicidade para um pedido já pago.',
  CONFIRMACAO_REVOGADA:
    'A InfinitePay não confirma mais um pagamento já registrado (possível estorno ou cancelamento).',
  OUTRO_ALERTA: 'Alerta de pagamento registrado no histórico do pedido.',
};

/** Prefixo da chave gravada pelo ConfirmPaymentService.alertOnce → motivo. */
const ALERT_REASONS: readonly (readonly [string, PaymentAttentionReason])[] = [
  ['valor', 'VALOR_DIVERGENTE'],
  ['extra', 'PAGAMENTO_EXTRA'],
  ['revogado', 'CONFIRMACAO_REVOGADA'],
  ['expirado-sem-confirmacao', 'EXPIRADO_SEM_CONFIRMACAO'],
];

/** Texto do cancelamento para o cliente, conforme a origem. */
const CUSTOMER_CANCEL_TEXT: Readonly<Record<string, string>> = {
  EXPIRACAO:
    'Pedido expirado: o pagamento não foi identificado dentro do prazo.',
  CLIENTE: 'Pedido cancelado por você.',
  MANUAL: 'Pedido cancelado pela loja.',
};

export const ORDER_INCLUDE = {
  itens: {
    orderBy: {
      id: 'asc',
    },
  },
  historico: {
    orderBy: {
      id: 'asc',
    },
  },
  pagamento: true,
  acompanhamento: {
    orderBy: {
      id: 'asc',
    },
  },
  // Dono do pedido (exibido somente para ADMIN)
  usuario: {
    select: {
      id: true,
      nome: true,
      email: true,
    },
  },
} satisfies Prisma.OrderInclude;

export type OrderWithRelations = Prisma.OrderGetPayload<{
  include: typeof ORDER_INCLUDE;
}>;

const toNumber = (value: Prisma.Decimal | number | null) =>
  value === null ? null : Number(value);

export class OrderMapper {
  /**
   * Pedido completo, exatamente como gravado na compra (snapshot): nada é
   * recalculado. `withCliente` inclui o dono do pedido (visão ADMIN).
   */
  static toResponse(
    order: OrderWithRelations,
    { withCliente = false }: { withCliente?: boolean } = {},
  ) {
    return {
      id: order.id,
      codigo: order.codigo,
      status: order.status,
      ...(withCliente && { cliente: order.usuario }),
      subtotal: toNumber(order.subtotal),
      desconto: toNumber(order.desconto),
      frete: toNumber(order.frete),
      total: toNumber(order.total),
      observacao: order.observacao,
      enderecoId: order.enderecoId,
      entrega: {
        destinatario: order.entregaDestinatario,
        cpf: order.entregaCpf,
        telefone: order.entregaTelefone,
        cep: order.entregaCep,
        endereco: order.entregaEndereco,
        numero: order.entregaNumero,
        complemento: order.entregaComplemento,
        bairro: order.entregaBairro,
        cidade: order.entregaCidade,
        estado: order.entregaEstado,
        pais: order.entregaPais,
      },
      itens: order.itens.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        productSizeId: item.productSizeId,
        nomeProduto: item.nomeProduto,
        variante: item.variante,
        tamanho: item.tamanho,
        sku: item.sku,
        imagem: item.imagem,
        quantidade: item.quantidade,
        precoUnitario: toNumber(item.precoUnitario),
        subtotal: toNumber(item.subtotal),
        patchId: item.patchId,
        nomePatch: item.nomePatch,
        precoPatch: toNumber(item.precoPatch),
        personalizacao: item.personalizacao,
        patchNome: item.patchNome,
        patchNumero: item.patchNumero,
        modoVenda: item.modoVenda,
        prazoDias: item.prazoDias,
      })),
      // ADMIN: texto completo (com a observação interna) e quem alterou.
      // Cliente: só o fato (status e data), nunca a observação interna.
      historico: order.historico.map((entry, index) => ({
        id: entry.id,
        status: entry.status,
        descricao: withCliente
          ? entry.descricao
          : OrderMapper.customerHistoryText(order, entry.status, index),
        ...(withCliente && { usuario: entry.usuario }),
        createdAt: entry.createdAt,
      })),
      pagamento: OrderMapper.payment(order, withCliente),
      ...OrderMapper.deadline(order),
      // ADMIN: pagamento que exige tratamento manual (ex.: pago e cancelado)
      ...(withCliente && OrderMapper.paymentAttention(order)),
      // Acompanhamento Piazada (timeline resolvida no backend)
      acompanhamento: resolveTracking(
        order.codigoAcompanhamento,
        order.acompanhamento,
        { comResponsavel: withCliente },
      ),
      // Ações do ADMIN calculadas pelas regras do backend (o React não as repete)
      ...(withCliente && { acoes: OrderMapper.adminActions(order) }),
      // Rastreio externo da transportadora
      codigoRastreio: order.codigoRastreio,
      transportadora: order.transportadora,
      previsaoEntrega: order.previsaoEntrega,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  /** Resumo para a listagem (sem histórico e com itens enxutos). */
  static toSummary(
    order: OrderWithRelations,
    { withCliente = false }: { withCliente?: boolean } = {},
  ) {
    return {
      id: order.id,
      codigo: order.codigo,
      status: order.status,
      ...(withCliente && { cliente: order.usuario }),
      subtotal: toNumber(order.subtotal),
      desconto: toNumber(order.desconto),
      frete: toNumber(order.frete),
      total: toNumber(order.total),
      quantidadeItens: order.itens.reduce(
        (sum, item) => sum + item.quantidade,
        0,
      ),
      itens: order.itens.map((item) => ({
        id: item.id,
        nomeProduto: item.nomeProduto,
        variante: item.variante,
        tamanho: item.tamanho,
        imagem: item.imagem,
        quantidade: item.quantidade,
      })),
      entrega: {
        cidade: order.entregaCidade,
        estado: order.entregaEstado,
      },
      pagamento: order.pagamento
        ? {
            metodo: order.pagamento.metodo,
            status: order.pagamento.status,
          }
        : null,
      ...OrderMapper.deadline(order),
      ...(withCliente && OrderMapper.paymentAttention(order)),
      codigoAcompanhamento: order.codigoAcompanhamento,
      acompanhamentoAtual: OrderMapper.currentTracking(order),
      // Rastreio da transportadora informado (detalhes só no GET /orders/:id)
      temRastreio: Boolean(order.codigoRastreio || order.transportadora),
      createdAt: order.createdAt,
    };
  }
  /**
   * Pagamento. Cliente: forma, status, valor e se o pagamento online já foi
   * iniciado. ADMIN: também os dados confirmados pela InfinitePay (nunca o
   * order_nsu completo nem credenciais).
   */
  private static payment(order: OrderWithRelations, admin: boolean) {
    const pagamento = order.pagamento;

    if (!pagamento) return null;

    const base = {
      id: pagamento.id,
      metodo: pagamento.metodo,
      status: pagamento.status,
      valor: toNumber(pagamento.valor),
      pagoEm: pagamento.pagoEm,
      online: Boolean(pagamento.gatewayOrderNsu),
    };

    if (!admin) return base;

    const payload = OrderMapper.gatewayPayload(pagamento.payload);

    return {
      ...base,
      gateway: pagamento.gateway,
      transacao: pagamento.transactionId,
      slug: pagamento.gatewaySlug,
      comprovanteUrl: pagamento.comprovanteUrl,
      parcelas: payload.installments,
      // Centavos → reais; paid_amount pode incluir juros do parcelamento
      valorCobrado: payload.amount === null ? null : payload.amount / 100,
      valorPago: payload.paidAmount === null ? null : payload.paidAmount / 100,
      alertas: payload.alertas.length,
    };
  }

  /**
   * ADMIN: pagamento que exige tratamento manual e POR QUÊ. Mesmo critério
   * do filtro da lista (FindOrderService.ATTENTION_SQL): pago em pedido
   * cancelado ou alerta registrado na confirmação da InfinitePay.
   */
  private static paymentAttention(order: OrderWithRelations) {
    const motivos = OrderMapper.paymentAttentionReasons(order);

    return {
      atencaoPagamento: motivos.length > 0,
      motivosAtencaoPagamento: motivos,
    };
  }

  private static paymentAttentionReasons(order: OrderWithRelations) {
    const pagamento = order.pagamento;

    if (!pagamento) return [];

    const motivos: { codigo: PaymentAttentionReason; descricao: string }[] = [];

    if (pagamento.status === 'PAID' && order.status === 'CANCELED') {
      const codigo =
        order.motivoCancelamento === 'EXPIRACAO'
          ? 'PAGO_EM_PEDIDO_EXPIRADO'
          : 'PAGO_EM_PEDIDO_CANCELADO';

      motivos.push({ codigo, descricao: PAYMENT_ATTENTION_LABELS[codigo] });
    }

    const prefixos = new Set(
      OrderMapper.gatewayPayload(pagamento.payload).alertas.map((alerta) =>
        typeof alerta === 'string' ? alerta.split(':')[0] : '',
      ),
    );

    for (const [prefixo, codigo] of ALERT_REASONS) {
      if (prefixos.has(prefixo)) {
        motivos.push({ codigo, descricao: PAYMENT_ATTENTION_LABELS[codigo] });
      }
    }

    // Alerta de tipo desconhecido não fica escondido
    if (
      [...prefixos].some(
        (prefixo) =>
          !ALERT_REASONS.some(([conhecido]) => conhecido === prefixo),
      )
    ) {
      motivos.push({
        codigo: 'OUTRO_ALERTA',
        descricao: PAYMENT_ATTENTION_LABELS.OUTRO_ALERTA,
      });
    }

    return motivos;
  }

  private static gatewayPayload(value: Prisma.JsonValue | null) {
    const data =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const int = (field: unknown) =>
      typeof field === 'number' && Number.isInteger(field) ? field : null;

    return {
      installments: int(data.installments),
      amount: int(data.amount),
      paidAmount: int(data.paidAmount),
      alertas: Array.isArray(data.alertas) ? data.alertas : [],
    };
  }

  /** Etapa atual do acompanhamento (para a lista). */
  private static currentTracking(order: OrderWithRelations) {
    const atual = currentTrackingEvent(order.acompanhamento);

    if (!atual) return null;

    const { evento, rotulo } = trackingInfo(atual.evento);

    return { evento, rotulo, createdAt: atual.createdAt };
  }

  /**
   * Prazo de pagamento e cancelamento (cliente e ADMIN). podeCancelar: o
   * cliente pode cancelar (antes do pagamento); a regra final é do backend.
   */
  private static deadline(order: OrderWithRelations) {
    return {
      expiraEm: order.expiraEm,
      canceladoEm: order.canceladoEm,
      motivoCancelamento: order.motivoCancelamento,
      podeCancelar:
        isOpenOrder(order.status) && order.pagamento?.status !== 'PAID',
    };
  }

  /**
   * Texto do histórico para o cliente (a 1ª entrada é a criação). O
   * cancelamento diz a origem (expiração, cliente ou loja), sem detalhes
   * internos; alertas internos posteriores aparecem só como o status.
   */
  private static customerHistoryText(
    order: OrderWithRelations,
    status: OrderWithRelations['status'],
    index: number,
  ) {
    if (index === 0) return 'Pedido criado.';

    const primeiroCancelamento = order.historico.findIndex(
      (entry) => entry.status === 'CANCELED',
    );

    if (
      status === 'CANCELED' &&
      index === primeiroCancelamento &&
      order.motivoCancelamento
    ) {
      return CUSTOMER_CANCEL_TEXT[order.motivoCancelamento];
    }

    return `Status alterado para "${ORDER_STATUS_LABELS[status]}".`;
  }

  /**
   * Próximos status que o ADMIN pode escolher ("Pago" fica de fora: só a
   * confirmação do pagamento o define) e o que pode fazer na timeline.
   */
  private static adminActions(order: OrderWithRelations) {
    return {
      statusPermitidos: allowedAdminStatusTransitions(order.status),
      podeRegistrarEtapa:
        trackingClosedReason(order.status, order.acompanhamento) === null,
      podeCorrigirUltima: order.acompanhamento.length > 0,
    };
  }
}
