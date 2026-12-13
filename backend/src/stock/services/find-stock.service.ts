import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  FindStockMovementsQuery,
  FindStockQuery,
} from '../dto/find-stock.query';
import { STOCK_ROW_INCLUDE, StockMapper } from '../stock.mapper';

const DEFAULT_LIMIT = 20;

@Injectable()
export class FindStockService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Estoque consolidado por tamanho da oferta (produtos não excluídos).
   * Filtros de texto/tamanho/aceita encomenda no banco; os de "disponível"
   * (quantidade − reservado) depois, no resultado.
   */
  async findAll(query: FindStockQuery) {
    const busca = query.busca?.trim();

    const where: Prisma.ProductVariantSizeWhereInput = {
      variant: {
        product: {
          deletedAt: null,
        },
      },
      ...(query.aceitaEncomenda !== undefined && {
        aceitaEncomenda: query.aceitaEncomenda,
      }),
      ...(query.sizeId && { sizeId: query.sizeId }),
      ...(busca && {
        OR: [
          { sku: { contains: busca, mode: 'insensitive' } },
          { variant: { sku: { contains: busca, mode: 'insensitive' } } },
          { variant: { nome: { contains: busca, mode: 'insensitive' } } },
          {
            variant: {
              product: { nome: { contains: busca, mode: 'insensitive' } },
            },
          },
        ],
      }),
    };

    const rows = await this.prisma.productVariantSize.findMany({
      where,
      include: STOCK_ROW_INCLUDE,
      orderBy: [
        { variant: { product: { nome: 'asc' } } },
        { variant: { ordem: 'asc' } },
        { variant: { id: 'asc' } },
        { size: { ordem: 'asc' } },
      ],
    });

    const items = rows
      .map((row) => StockMapper.toRow(row))
      .filter((item) => {
        if (query.semDisponivel && item.disponivel !== 0) {
          return false;
        }

        if (
          query.disponivelAte &&
          !(item.disponivel >= 1 && item.disponivel <= query.disponivelAte)
        ) {
          return false;
        }

        return true;
      });

    return { items, total: items.length };
  }

  /** Histórico de um tamanho, mais recente primeiro. */
  async findMovements(variantSizeId: number, query: FindStockMovementsQuery) {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_LIMIT;

    const row = await this.prisma.productVariantSize.findFirst({
      where: {
        id: variantSizeId,
        variant: {
          product: {
            deletedAt: null,
          },
        },
      },
      include: STOCK_ROW_INCLUDE,
    });

    if (!row) {
      throw new NotFoundException('Tamanho não encontrado.');
    }

    const where = { stock: { variantSizeId } };

    const [movements, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      estoque: StockMapper.toRow(row),
      items: movements.map((movement) => StockMapper.toMovement(movement)),
      total,
      page,
      limit,
    };
  }
}
