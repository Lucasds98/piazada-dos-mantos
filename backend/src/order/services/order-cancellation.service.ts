import { Injectable } from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  Prisma,
  StockMovementType,
} from '@prisma/client';

type LockedStock = { id: number; quantidade: number };

export interface CancelOrderInput {
  orderId: number;
  codigo: string;
  motivo: CancellationReason;
  /** Quem cancelou (e-mail do admin/cliente ou o sistema). */
  autor: string;
  /** Texto do histórico (motivo e data legíveis). */
  descricao: string;
  /** Observação das movimentações de devolução. */
  observacaoEstoque: string;
  em?: Date;
}

/**
 * Cancelamento seguro de pedido, ÚNICO caminho usado pelo admin, pelo
 * cliente e pela expiração automática.
 *
 * Pré-condição: o chamador está dentro de uma transação, travou o pedido
 * (`lockOrder`, o mesmo FOR UPDATE da confirmação de pagamento) e conferiu
 * que o status permite cancelar. Aqui o pedido vira CANCELED com data e
 * motivo, o estoque baixado na venda volta exatamente uma vez e o histórico
 * registra autor, data e motivo.
 */
@Injectable()
export class OrderCancellationService {
  /** Trava a linha do pedido; false = pedido inexistente. */
  async lockOrder(tx: Prisma.TransactionClient, orderId: number) {
    const locked = await tx.$queryRaw<{ id: number }[]>(
      Prisma.sql`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`,
    );

    return locked.length > 0;
  }

  async cancel(tx: Prisma.TransactionClient, input: CancelOrderInput) {
    const em = input.em ?? new Date();

    await tx.order.update({
      where: {
        id: input.orderId,
      },
      data: {
        status: OrderStatus.CANCELED,
        canceladoEm: em,
        motivoCancelamento: input.motivo,
      },
    });

    await this.returnStock(tx, input);

    await this.recordHistory(tx, input, em);
  }

  /** Histórico: autor, data (= canceladoEm) e motivo legível. */
  private recordHistory(
    tx: Prisma.TransactionClient,
    input: CancelOrderInput,
    em: Date,
  ) {
    return tx.orderHistory.create({
      data: {
        orderId: input.orderId,
        status: OrderStatus.CANCELED,
        descricao: input.descricao,
        usuario: input.autor,
        createdAt: em,
      },
    });
  }

  /**
   * Devolve ao estoque o que a venda deste pedido baixou (movimentações
   * SALE com a referência = código do pedido; itens sob encomenda não têm
   * baixa e não voltam). Cada linha de estoque é travada (FOR UPDATE), como
   * nas alterações manuais, e a devolução vira uma movimentação
   * CANCELED_ORDER com a mesma referência. Se já houver devolução para o
   * pedido, nada é devolvido de novo; o índice único parcial
   * (referencia, stockId) de CANCELED_ORDER barra qualquer duplicata.
   *
   * Travas em ordem crescente de tamanho (variantSizeId), a mesma ordem da
   * baixa na criação do pedido: sem deadlock entre venda e cancelamento.
   */
  private async returnStock(
    tx: Prisma.TransactionClient,
    input: CancelOrderInput,
  ) {
    const { codigo } = input;

    const jaDevolvido = await tx.stockMovement.count({
      where: {
        referencia: codigo,
        tipo: StockMovementType.CANCELED_ORDER,
      },
    });

    if (jaDevolvido) return;

    const vendas = await tx.stockMovement.findMany({
      where: {
        referencia: codigo,
        tipo: StockMovementType.SALE,
      },
      select: {
        stockId: true,
        quantidade: true,
        stock: {
          select: {
            variantSizeId: true,
          },
        },
      },
    });

    // Venda grava a variação negativa (depois − antes)
    const porEstoque = new Map<
      number,
      { variantSizeId: number; devolver: number }
    >();

    for (const venda of vendas) {
      const atual = porEstoque.get(venda.stockId);

      porEstoque.set(venda.stockId, {
        variantSizeId: venda.stock.variantSizeId,
        devolver: (atual?.devolver ?? 0) - venda.quantidade,
      });
    }

    const ordered = [...porEstoque].sort(
      ([, a], [, b]) => a.variantSizeId - b.variantSizeId,
    );

    for (const [stockId, { devolver }] of ordered) {
      if (devolver <= 0) continue;

      const [atual] = await tx.$queryRaw<LockedStock[]>(
        Prisma.sql`SELECT id, quantidade FROM "stocks" WHERE id = ${stockId} FOR UPDATE`,
      );

      if (!atual) continue;

      const novo = atual.quantidade + devolver;

      await tx.stock.update({
        where: {
          id: stockId,
        },
        data: {
          quantidade: novo,
        },
      });

      await tx.stockMovement.create({
        data: {
          stockId,
          tipo: StockMovementType.CANCELED_ORDER,
          quantidade: devolver,
          quantidadeAntes: atual.quantidade,
          quantidadeDepois: novo,
          observacao: input.observacaoEstoque,
          referencia: codigo,
          registradoPor: input.autor,
        },
      });
    }
  }
}
