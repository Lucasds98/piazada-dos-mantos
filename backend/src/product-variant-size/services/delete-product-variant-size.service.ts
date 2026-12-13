import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteProductVariantSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(productId: number, variantId: number, variantSizeId: number) {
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
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho não encontrado na variante.');
    }

    if (
      variantSize.estoque &&
      (variantSize.estoque.quantidade > 0 || variantSize.estoque.reservado > 0)
    ) {
      throw new ConflictException(
        'Não é possível remover um tamanho que possui estoque ou quantidade reservada.',
      );
    }

    await this.prisma.productVariantSize.delete({
      where: {
        id: variantSizeId,
      },
    });

    return {
      success: true,
      message: 'Tamanho removido da variante com sucesso.',
    };
  }
}
