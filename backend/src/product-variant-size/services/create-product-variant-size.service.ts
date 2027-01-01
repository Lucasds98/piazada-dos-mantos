import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma, StockMovementType, Usuario } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { gradeDoProduto, NOME_DA_GRADE } from '../../size/size-grade';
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
      include: {
        product: { select: { tipo: true } },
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

    // A grade vem do tipo do produto: o admin não escolhe
    const grade = gradeDoProduto(variant.product.tipo);

    if (size.grade !== grade) {
      throw new ConflictException(
        `O tamanho ${size.nome} não é da grade ${NOME_DA_GRADE[grade]}, usada por este tipo de produto.`,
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

    const criar = async (tx: Prisma.TransactionClient) => {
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
    };

    const result = await this.prisma
      .$transaction(criar)
      .catch((error: unknown) => {
        // Tamanho removido da grade entre a conferência e a gravação (FK)
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2003'
        ) {
          throw new NotFoundException('Tamanho não encontrado.');
        }

        throw error;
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
