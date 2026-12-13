import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { StockMovementType, Usuario } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { StockMovementService } from '../../stock/services/stock-movement.service';
import { CreateProductVariantSizeDto } from '../dto/create-product-variant-size.dto';

@Injectable()
export class CreateProductVariantSizeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockMovementService: StockMovementService,
  ) {}

  async execute(
    productId: number,
    variantId: number,
    data: CreateProductVariantSizeDto,
    admin: Pick<Usuario, 'email'> | null = null,
  ) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    // Encomenda sem prazo deixaria o cliente sem previsão de entrega
    if (data.aceitaEncomenda && !variant.prazoDias) {
      throw new BadRequestException(
        'Informe o prazo da encomenda (dias) na versão antes de aceitar encomenda neste tamanho.',
      );
    }

    const size = await this.prisma.size.findUnique({
      where: {
        id: data.sizeId,
      },
    });

    if (!size) {
      throw new NotFoundException('Tamanho não encontrado.');
    }

    if (!size.ativo) {
      throw new ConflictException(
        'Não é possível vincular um tamanho inativo.',
      );
    }

    const existing = await this.prisma.productVariantSize.findUnique({
      where: {
        variantId_sizeId: {
          variantId,
          sizeId: data.sizeId,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Este tamanho já está vinculado à variante.');
    }

    // SKU do tamanho é único somente dentro da mesma variante
    if (data.sku) {
      const existingSku = await this.prisma.productVariantSize.findFirst({
        where: {
          variantId,
          sku: data.sku,
        },
      });

      if (existingSku) {
        throw new ConflictException(
          'Já existe um tamanho com este SKU nesta oferta.',
        );
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const variantSize = await tx.productVariantSize.create({
        data: {
          variantId,
          sizeId: data.sizeId,
          sku: data.sku,
          aceitaEncomenda: data.aceitaEncomenda ?? false,
        },
      });

      const quantidade = data.quantidade ?? 0;

      // Todo tamanho nasce com estoque zerado
      await tx.stock.create({
        data: {
          variantSizeId: variantSize.id,
          quantidade: 0,
          reservado: 0,
        },
      });

      // Estoque inicial passa pelo serviço único (ajuste registrado)
      if (quantidade !== 0) {
        await this.stockMovementService.apply(tx, {
          variantSizeId: variantSize.id,
          tipo: StockMovementType.ADJUSTMENT,
          quantidade,
          observacao: 'Estoque inicial.',
          registradoPor: admin?.email ?? null,
        });
      }

      return variantSize;
    });

    return this.prisma.productVariantSize.findUnique({
      where: {
        id: result.id,
      },
      include: {
        size: true,
        estoque: true,
      },
    });
  }
}
