import { Injectable, NotFoundException } from '@nestjs/common';
import { PerfilUsuario, Prisma, Usuario } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';

type Viewer = Pick<Usuario, 'id' | 'perfil'>;

/** Paginação opcional (ainda não exposta na API). */
export interface FindOrdersOptions {
  skip?: number;
  take?: number;
}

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

  /** Pedidos do escopo, do mais recente para o mais antigo. */
  async findAll(viewer: Viewer, options: FindOrdersOptions = {}) {
    const where = this.scope(viewer);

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
