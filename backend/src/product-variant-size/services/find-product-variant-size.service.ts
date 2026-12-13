import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FindProductVariantSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(productId: number, variantId: number) {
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

    return this.prisma.productVariantSize.findMany({
      where: {
        variantId,
      },
      include: {
        size: true,
        estoque: true,
      },
      orderBy: {
        size: {
          ordem: 'asc',
        },
      },
    });
  }

  async findOne(productId: number, variantId: number, variantSizeId: number) {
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
        size: true,
        estoque: true,
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho não encontrado na variante.');
    }

    return variantSize;
  }
}
