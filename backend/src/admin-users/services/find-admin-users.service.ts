import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  ADMIN_USER_LIST_SELECT,
  AdminUserListRow,
} from '../admin-users.select';
import { ListAdminUsersQueryDto } from '../dto/list-admin-users-query.dto';

// CPF é gravado só com dígitos; abaixo disso a busca casaria quase tudo
const MIN_CPF_DIGITS = 3;

/** Listagem paginada de usuários para o admin (busca e filtros no banco). */
@Injectable()
export class FindAdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: ListAdminUsersQueryDto) {
    const { page, limit } = query;
    const where = this.where(query);

    const [rows, total] = await Promise.all([
      this.prisma.usuario.findMany({
        where,
        select: ADMIN_USER_LIST_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.usuario.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toItem(row)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  private where(query: ListAdminUsersQueryDto): Prisma.UsuarioWhereInput {
    const where: Prisma.UsuarioWhereInput = {};

    if (query.perfil) where.perfil = query.perfil;

    if (query.situacao) where.ativo = query.situacao === 'ativo';

    if (query.busca) {
      const termo = query.busca;
      const digitos = termo.replace(/\D/g, '');

      where.OR = [
        { nome: { contains: termo, mode: 'insensitive' } },
        { email: { contains: termo, mode: 'insensitive' } },
        ...(digitos.length >= MIN_CPF_DIGITS
          ? [{ cpf: { contains: digitos } }]
          : []),
      ];
    }

    return where;
  }

  private toItem({ _count, ...usuario }: AdminUserListRow) {
    return {
      ...usuario,
      pedidos: _count.pedidos,
    };
  }
}
