import { Injectable, NotFoundException } from '@nestjs/common';

import * as fs from 'fs';
import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteProductVariantImageService {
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

    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
      include: {
        product: {
          include: {
            team: {
              include: {
                league: {
                  include: {
                    country: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    const remainingImages = await this.prisma.variantImage.findMany({
      where: {
        variantId,
        id: {
          not: imageId,
        },
      },
      orderBy: [
        {
          ordem: 'asc',
        },
        {
          id: 'asc',
        },
      ],
    });

    // Remove o arquivo físico
    const destination = path.resolve(
      process.cwd(),
      '..',
      'public',
      'images',
      variant.product.team.league.country.slug,
      variant.product.team.league.slug,
      variant.product.team.slug,
      variant.product.folder,
      'variants',
      String(variant.id),
    );

    const fileName = path.basename(image.url);
    const filePath = path.join(destination, fileName);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Remove o registro do banco
    await this.prisma.variantImage.delete({
      where: {
        id: imageId,
      },
    });

    // Se a imagem removida era a principal,
    // define outra imagem como principal.
    if (image.principal && remainingImages.length > 0) {
      await this.prisma.variantImage.update({
        where: {
          id: remainingImages[0].id,
        },
        data: {
          principal: true,
        },
      });
    }

    // Reorganiza a ordem das imagens restantes
    const imagesAfterDelete = await this.prisma.variantImage.findMany({
      where: {
        variantId,
      },
      orderBy: [
        {
          ordem: 'asc',
        },
        {
          id: 'asc',
        },
      ],
    });

    for (let index = 0; index < imagesAfterDelete.length; index++) {
      const currentImage = imagesAfterDelete[index];

      if (currentImage.ordem !== index) {
        await this.prisma.variantImage.update({
          where: {
            id: currentImage.id,
          },
          data: {
            ordem: index,
          },
        });
      }
    }

    return {
      success: true,
      message: 'Imagem removida da variante com sucesso.',
    };
  }
}
