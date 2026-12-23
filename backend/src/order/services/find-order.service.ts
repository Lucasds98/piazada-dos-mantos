import { Injectable, NotFoundException } from '@nestjs/common';
import {
  OrderStatus,
  PerfilUsuario,
  Prisma,
  TrackingEvent,
  Usuario,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_ORDERS_PER_PAGE,
  ListOrdersQueryDto,
} from '../dto/list-orders-query.dto';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';
import { ORDER_STATUS_LABELS } from '../order-status.rules';
import { TRACKING_CATALOG, trackingIndex } from '../order-tracking';

type Viewer = Pick<Usuario, 'id' | 'perfil'>;

/** Paginação e filtros (todos opcionais; o escopo vem sempre do viewer). */
export interface FindOrdersOptions {
  skip?: number;
  take?: number;
  status?: OrderStatus;
  etapa?: TrackingEvent;
  busca?: string | null;
  /** Só pedidos com pagamento que exige tratamento manual (ADMIN). */
  atencaoPagamento?: boolean;
}

/**
 * Pedidos cujo pagamento exige tratamento manual. MESMO critério de
 * OrderMapper.paymentAttention: pago em pedido cancelado ou alerta
 * registrado na confirmação da InfinitePay (payload.alertas não vazio).
 */
const ATTENTION_FROM = Prisma.sql`
  FROM "orders" o
  JOIN "payments" p ON p."orderId" = o.id
  WHERE (o.status = 'CANCELED' AND p.status = 'PAID')
     OR (
       jsonb_typeof(p.payload -> 'alertas') = 'array'
       AND jsonb_array_length(p.payload -> 'alertas') > 0
     )`;

@Injectable()
export class FindOrderService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Escopo da consulta: CUSTOMER vê apenas os próprios pedidos; ADMIN vê
   * todos (mesmo critério do AdminGuard). O dono vem sempre do token.
   */
  private scope(viewer: Viewer): Prisma.OrderWhereInput {
    return viewer.perfil === PerfilUsuario.ADMIN
      ? {}
      : { usuarioId: viewer.id };
  }

  private isAdmin(viewer: Viewer) {
    return viewer.perfil === PerfilUsuario.ADMIN;
  }

  /** Filtros dentro do escopo (o escopo nunca é afrouxado por eles). */
  private where(
    viewer: Viewer,
    options: FindOrdersOptions,
    attentionIds: number[] | null = null,
  ): Prisma.OrderWhereInput {
    const filtros: Prisma.OrderWhereInput[] = [];

    if (attentionIds) filtros.push({ id: { in: attentionIds } });

    if (options.status) filtros.push({ status: options.status });

    if (options.etapa) filtros.push(this.currentStageIs(options.etapa));

    if (options.busca) {
      const contains = {
        contains: options.busca,
        mode: Prisma.QueryMode.insensitive,
      };

      filtros.push({
        OR: [
          { codigo: contains },
          { codigoAcompanhamento: contains },
          // Nome/e-mail do cliente: só faz sentido (e só vale) para o ADMIN
          ...(this.isAdmin(viewer)
            ? [
                { usuario: { nome: contains } },
                { usuario: { email: contains } },
              ]
            : []),
        ],
      });
    }

    const scope = this.scope(viewer);

    return filtros.length ? { AND: [scope, ...filtros] } : scope;
  }

  /**
   * Etapa ATUAL = a mais avançada registrada (a timeline só avança): tem o
   * evento e nenhum evento posterior a ele no catálogo.
   */
  private currentStageIs(etapa: TrackingEvent): Prisma.OrderWhereInput {
    const posteriores = TRACKING_CATALOG.map((item) => item.evento).filter(
      (evento) => trackingIndex(evento) > trackingIndex(etapa),
    );

    return {
      acompanhamento: {
        some: { evento: etapa },
        ...(posteriores.length && {
          none: { evento: { in: posteriores } },
        }),
      },
    };
  }

  /** Ids dos pedidos com pagamento que exige tratamento manual. */
  private async attentionIds(): Promise<number[]> {
    const rows = await this.prisma.$queryRaw<{ id: number }[]>(
      Prisma.sql`SELECT o.id ${ATTENTION_FROM}`,
    );

    return rows.map((row) => row.id);
  }

  /** Quantos pedidos exigem tratamento manual do pagamento (ADMIN). */
  private async attentionTotal(): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ total: number }[]>(
      Prisma.sql`SELECT count(*)::int AS total ${ATTENTION_FROM}`,
    );

    return row?.total ?? 0;
  }

  /** Pedidos do escopo, do mais recente para o mais antigo. */
  async findAll(viewer: Viewer, options: FindOrdersOptions = {}) {
    // Filtro de atenção: só o ADMIN (o cliente nunca vê esse indicador)
    const attentionIds =
      options.atencaoPagamento && this.isAdmin(viewer)
        ? await this.attentionIds()
        : null;
    const where = this.where(viewer, options, attentionIds);

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: options.skip,
        take: options.take,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) =>
        OrderMapper.toSummary(order, { withCliente: this.isAdmin(viewer) }),
      ),
      total,
    };
  }

  /** Opções dos filtros (rótulos do backend; o React não os repete). */
  private filterOptions() {
    return {
      status: Object.values(OrderStatus).map((value) => ({
        value,
        label: ORDER_STATUS_LABELS[value],
      })),
      etapas: TRACKING_CATALOG.map(({ evento, rotulo }) => ({
        value: evento,
        label: rotulo,
      })),
    };
  }

  /**
   * GET /orders: filtros + paginação opcional. Com `pagina` ou `porPagina`
   * a resposta traz também pagina, porPagina, totalPaginas e as opções dos
   * filtros; sem eles, a lista vem completa (como antes).
   */
  async list(viewer: Viewer, query: ListOrdersQueryDto = {}) {
    const filtros = {
      status: query.status,
      etapa: query.etapa,
      busca: query.busca,
      atencaoPagamento: query.atencaoPagamento,
    };

    if (query.pagina === undefined && query.porPagina === undefined) {
      return this.findAll(viewer, filtros);
    }

    const pagina = query.pagina ?? 1;
    const porPagina = query.porPagina ?? DEFAULT_ORDERS_PER_PAGE;

    const result = await this.findAll(viewer, {
      ...filtros,
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    });

    return {
      ...result,
      pagina,
      porPagina,
      totalPaginas: Math.max(1, Math.ceil(result.total / porPagina)),
      filtros: this.filterOptions(),
      // ADMIN: aviso no painel, independente dos filtros aplicados
      ...(this.isAdmin(viewer) && {
        atencaoPagamentoTotal: await this.attentionTotal(),
      }),
    };
  }

  /** Pedido do escopo; fora dele (ou inexistente) → 404. */
  async findOne(viewer: Viewer, id: number) {
    const order = await this.prisma.order.findFirst({
      where: {
        id,
        ...this.scope(viewer),
      },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      throw new NotFoundException('Pedido não encontrado.');
    }

    return OrderMapper.toResponse(order, {
      withCliente: this.isAdmin(viewer),
    });
  }
}
