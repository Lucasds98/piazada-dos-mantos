import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SetProductVariantPrincipalImageService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(productId: number, variantId: number, imageId: number) {
    const image = await this.prisma.variantImage.findFirst({
      where: {
        id: imageId,
        variantId,
        variant: {
          productId,
          product: {
            deletedAt: null,
          },
        },
      },
    });

    if (!image) {
      throw new NotFoundException('Imagem não encontrada na variante.');
    }

    await this.prisma.$transaction([
      this.prisma.variantImage.updateMany({
        where: {
          variantId,
        },
        data: {
          principal: false,
        },
      }),

      this.prisma.variantImage.update({
        where: {
          id: imageId,
        },
        data: {
          principal: true,
        },
      }),
    ]);

    return this.prisma.variantImage.findUnique({
      where: {
        id: imageId,
      },
    });
  }
}
