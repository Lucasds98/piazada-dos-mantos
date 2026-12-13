import { Prisma } from '@prisma/client';

import { allowedStatusTransitions } from './order-status.rules';
import {
  currentTrackingEvent,
  resolveTracking,
  trackingClosedReason,
  trackingInfo,
} from './order-tracking';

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
      historico: order.historico.map((entry) => ({
        id: entry.id,
        status: entry.status,
        descricao: entry.descricao,
        createdAt: entry.createdAt,
      })),
      pagamento: order.pagamento
        ? {
            id: order.pagamento.id,
            metodo: order.pagamento.metodo,
            status: order.pagamento.status,
            valor: toNumber(order.pagamento.valor),
          }
        : null,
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
      codigoAcompanhamento: order.codigoAcompanhamento,
      acompanhamentoAtual: OrderMapper.currentTracking(order),
      // Rastreio da transportadora informado (detalhes só no GET /orders/:id)
      temRastreio: Boolean(order.codigoRastreio || order.transportadora),
      createdAt: order.createdAt,
    };
  }
  /** Etapa atual do acompanhamento (para a lista). */
  private static currentTracking(order: OrderWithRelations) {
    const atual = currentTrackingEvent(order.acompanhamento);

    if (!atual) return null;

    const { evento, rotulo } = trackingInfo(atual.evento);

    return { evento, rotulo, createdAt: atual.createdAt };
  }

  /** Próximos status permitidos e o que o ADMIN pode fazer na timeline. */
  private static adminActions(order: OrderWithRelations) {
    return {
      statusPermitidos: allowedStatusTransitions(order.status),
      podeRegistrarEtapa:
        trackingClosedReason(order.status, order.acompanhamento) === null,
      podeCorrigirUltima: order.acompanhamento.length > 0,
    };
  }
}
