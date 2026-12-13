import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockMovementType, Usuario } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateStockMovementDto } from '../dto/create-stock-movement.dto';
import { StockMapper } from '../stock.mapper';

/** Movimentações manuais permitidas (venda, devolução e cancelamento não). */
export type ManualStockMovementType =
  | typeof StockMovementType.ENTRY
  | typeof StockMovementType.EXIT
  | typeof StockMovementType.ADJUSTMENT;

export interface ApplyStockMovementParams {
  variantSizeId: number;
  tipo: ManualStockMovementType;
  // ENTRY/EXIT: quanto entra/sai; ADJUSTMENT: novo total
  quantidade: number;
  observacao?: string | null;
  registradoPor: string | null;
}

type LockedStock = { id: number; quantidade: number; reservado: number };

@Injectable()
export class StockMovementService {
  constructor(private readonly prisma: PrismaService) {}

  /** Endpoint do ADMIN: aplica a movimentação em uma transação própria. */
  async execute(
    admin: Pick<Usuario, 'email'>,
    variantSizeId: number,
    data: CreateStockMovementDto,
  ) {
    const result = await this.prisma.$transaction((tx) =>
      this.apply(tx, {
        variantSizeId,
        tipo: data.tipo,
        quantidade: data.quantidade,
        observacao: data.observacao ?? null,
        registradoPor: admin.email,
      }),
    );

    return {
      estoque: StockMapper.toStockState(result.stock),
      movimentacao: result.movement
        ? StockMapper.toMovement(result.movement)
        : null,
    };
  }

  /**
   * FONTE ÚNICA de alteração manual de quantidade (endpoint de estoque e
   * edição do tamanho no produto). Deve rodar dentro de uma transação:
   * bloqueia a linha do estoque (FOR UPDATE), então uma venda concorrente
   * espera ou é esperada — nenhuma baixa é sobrescrita. A venda continua com
   * a própria baixa condicional (create-order.service).
   */
  async apply(tx: Prisma.TransactionClient, params: ApplyStockMovementParams) {
    const variantSize = await tx.productVariantSize.findFirst({
      where: {
        id: params.variantSizeId,
        variant: {
          product: {
            deletedAt: null,
          },
        },
      },
      select: {
        id: true,
        variant: {
          select: {
            disponibilidade: true,
          },
        },
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho não encontrado.');
    }

    // Garante a linha (todo tamanho já nasce com estoque; aqui é só defesa)
    await tx.stock.upsert({
      where: {
        variantSizeId: params.variantSizeId,
      },
      create: {
        variantSizeId: params.variantSizeId,
        quantidade: 0,
        reservado: 0,
      },
      update: {},
    });

    const [atual] = await tx.$queryRaw<LockedStock[]>(
      Prisma.sql`SELECT id, quantidade, reservado FROM "stocks" WHERE "variantSizeId" = ${params.variantSizeId} FOR UPDATE`,
    );

    const novo = this.nextQuantity(atual, params);

    // Ajuste para o mesmo total: nada muda e nenhuma movimentação é criada
    if (novo === atual.quantidade) {
      return { stock: atual, movement: null };
    }

    const stock = await tx.stock.update({
      where: {
        id: atual.id,
      },
      data: {
        quantidade: novo,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        stockId: atual.id,
        tipo: params.tipo,
        // Variação (depois − antes), mesmo padrão da venda
        quantidade: novo - atual.quantidade,
        quantidadeAntes: atual.quantidade,
        quantidadeDepois: novo,
        observacao: params.observacao ?? null,
        registradoPor: params.registradoPor,
      },
    });

    return { stock, movement };
  }

  private nextQuantity(atual: LockedStock, params: ApplyStockMovementParams) {
    const { tipo, quantidade } = params;

    if (!Number.isInteger(quantidade) || quantidade < 0) {
      throw new BadRequestException('Quantidade inválida.');
    }

    if (tipo === StockMovementType.ENTRY) {
      if (quantidade < 1) {
        throw new BadRequestException('Informe quanto vai entrar (mínimo 1).');
      }

      return atual.quantidade + quantidade;
    }

    if (tipo === StockMovementType.EXIT) {
      if (quantidade < 1) {
        throw new BadRequestException('Informe quanto vai sair (mínimo 1).');
      }

      const disponivel = atual.quantidade - atual.reservado;

      if (quantidade > disponivel) {
        throw new ConflictException(
          `Estoque insuficiente: disponível ${disponivel}` +
            (atual.reservado ? ` (reservado ${atual.reservado})` : '') +
            `, retirada solicitada ${quantidade}.`,
        );
      }

      return atual.quantidade - quantidade;
    }

    // ADJUSTMENT: novo total absoluto (nunca abaixo do reservado)
    if (quantidade < atual.reservado) {
      throw new ConflictException(
        `O novo estoque (${quantidade}) não pode ser menor que o reservado (${atual.reservado}).`,
      );
    }

    return quantidade;
  }
}
