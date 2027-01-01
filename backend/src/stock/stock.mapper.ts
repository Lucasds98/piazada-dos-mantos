import { Prisma, StockMovement } from '@prisma/client';

import { sizeSaleState } from '../product-variant-size/sale-mode';

export const STOCK_ROW_INCLUDE = {
  size: true,
  estoque: true,
  variant: {
    include: {
      product: {
        select: {
          id: true,
          nome: true,
        },
      },
    },
  },
} satisfies Prisma.ProductVariantSizeInclude;

export type StockRow = Prisma.ProductVariantSizeGetPayload<{
  include: typeof STOCK_ROW_INCLUDE;
}>;

export class StockMapper {
  /** Linha da listagem consolidada (uma por tamanho da oferta). */
  static toRow(row: StockRow) {
    const quantidade = row.estoque?.quantidade ?? 0;
    const reservado = row.estoque?.reservado ?? 0;

    return {
      variantSizeId: row.id,
      stockId: row.estoque?.id ?? null,
      produto: row.variant.product,
      variante: {
        id: row.variant.id,
        nome: row.variant.nome,
        modelo: row.variant.modelo,
        manga: row.variant.manga,
        prazoDias: row.variant.prazoDias,
        ativo: row.variant.ativo,
      },
      tamanho: {
        id: row.size.id,
        nome: row.size.nome,
        grade: row.size.grade,
        ordem: row.size.ordem,
      },
      sku: row.sku ?? row.variant.sku ?? null,
      quantidade,
      reservado,
      disponivel: Math.max(0, quantidade - reservado),
      // Fornecedor aceita encomenda deste tamanho + modo atual na loja
      aceitaEncomenda: row.aceitaEncomenda,
      modo: sizeSaleState(row),
    };
  }

  static toStockState(stock: { quantidade: number; reservado: number }) {
    return {
      quantidade: stock.quantidade,
      reservado: stock.reservado,
      disponivel: Math.max(0, stock.quantidade - stock.reservado),
    };
  }

  static toMovement(movement: StockMovement) {
    return {
      id: movement.id,
      tipo: movement.tipo,
      quantidade: movement.quantidade,
      quantidadeAntes: movement.quantidadeAntes,
      quantidadeDepois: movement.quantidadeDepois,
      observacao: movement.observacao,
      referencia: movement.referencia,
      registradoPor: movement.registradoPor,
      createdAt: movement.createdAt,
    };
  }
}
