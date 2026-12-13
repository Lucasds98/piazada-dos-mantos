import { Injectable, NotFoundException } from '@nestjs/common';

import { AddressMapper } from '../../address/address.mapper';
import { ORDER_INCLUDE, OrderMapper } from '../../order/order.mapper';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_USER_SELECT } from '../admin-users.select';

// Pedidos exibidos no detalhe do usuário (o total vem à parte)
export const ADMIN_USER_RECENT_ORDERS = 10;

/**
 * Detalhe de um usuário para o admin: dados pessoais, endereços e pedidos
 * recentes (resumo da listagem de pedidos). Sem senha nem tokens.
 */
@Injectable()
export class FindAdminUserService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(id: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        ...ADMIN_USER_SELECT,
        _count: {
          select: {
            pedidos: true,
            favoritos: true,
          },
        },
      },
    });

    if (!usuario) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const [enderecos, pedidos] = await Promise.all([
      this.prisma.address.findMany({
        where: { usuarioId: id },
        orderBy: [{ principal: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.order.findMany({
        where: { usuarioId: id },
        include: ORDER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: ADMIN_USER_RECENT_ORDERS,
      }),
    ]);

    const { _count, ...dados } = usuario;

    return {
      ...dados,
      favoritos: _count.favoritos,
      enderecos: AddressMapper.toList(enderecos),
      pedidos: {
        total: _count.pedidos,
        recentes: pedidos.map((order) => OrderMapper.toSummary(order)),
      },
    };
  }
}
