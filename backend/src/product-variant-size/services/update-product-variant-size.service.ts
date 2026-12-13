import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { StockMovementType, Usuario } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { StockMovementService } from '../../stock/services/stock-movement.service';
import { UpdateProductVariantSizeDto } from '../dto/update-product-variant-size.dto';

@Injectable()
export class UpdateProductVariantSizeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockMovementService: StockMovementService,
  ) {}

  async execute(
    productId: number,
    variantId: number,
    variantSizeId: number,
    data: UpdateProductVariantSizeDto,
    admin: Pick<Usuario, 'email'> | null = null,
  ) {
    const variantSize = await this.prisma.productVariantSize.findFirst({
      where: {
        id: variantSizeId,
        variantId,
        variant: {
          productId,
          product: {
            deletedAt: null,
          },
        },
      },
      include: {
        estoque: true,
        variant: {
          select: {
            prazoDias: true,
          },
        },
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho não encontrado na variante.');
    }

    // Encomenda sem prazo deixaria o cliente sem previsão de entrega
    if (data.aceitaEncomenda && !variantSize.variant.prazoDias) {
      throw new BadRequestException(
        'Informe o prazo da encomenda (dias) na versão antes de aceitar encomenda neste tamanho.',
      );
    }

    // SKU do tamanho é único somente dentro da mesma variante
    if (data.sku !== undefined && data.sku !== variantSize.sku) {
      const existingSku = await this.prisma.productVariantSize.findFirst({
        where: {
          variantId,
          sku: data.sku,
          id: {
            not: variantSizeId,
          },
        },
      });

      if (existingSku) {
        throw new ConflictException(
          'Já existe um tamanho com este SKU nesta oferta.',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (data.sku !== undefined || data.aceitaEncomenda !== undefined) {
        await tx.productVariantSize.update({
          where: {
            id: variantSizeId,
          },
          data: {
            ...(data.sku !== undefined && { sku: data.sku }),
            ...(data.aceitaEncomenda !== undefined && {
              aceitaEncomenda: data.aceitaEncomenda,
            }),
          },
        });
      }

      // Novo total = ajuste pelo serviço único de estoque (linha bloqueada,
      // sem sobrescrever venda concorrente; sem movimento se não mudou)
      if (data.quantidade !== undefined) {
        await this.stockMovementService.apply(tx, {
          variantSizeId,
          tipo: StockMovementType.ADJUSTMENT,
          quantidade: data.quantidade,
          observacao: 'Ajuste manual de estoque.',
          registradoPor: admin?.email ?? null,
        });
      }
    });

    return this.prisma.productVariantSize.findUnique({
      where: {
        id: variantSizeId,
      },
      include: {
        size: true,
        estoque: true,
      },
    });
  }
}
