import { Injectable, NotFoundException } from '@nestjs/common';

import * as fs from 'fs';
import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteProductVariantPhotoService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(productId: number, variantId: number, photoId: number) {
    const photo = await this.prisma.productVariantPhoto.findFirst({
      where: {
        id: photoId,
        variantId,
        variant: {
          productId,
          product: {
            deletedAt: null,
          },
        },
      },
    });

    if (!photo) {
      throw new NotFoundException('Foto não encontrada na variante.');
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

    const remainingPhotos = await this.prisma.productVariantPhoto.findMany({
      where: {
        variantId,
        id: {
          not: photoId,
        },
      },
      orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
    });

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
      'photos',
    );

    const fileName = path.basename(photo.url);

    const filePath = path.join(destination, fileName);

    console.log('====================================');
    console.log('DELETE FOTO');
    console.log('process.cwd():', process.cwd());
    console.log('destination:', destination);
    console.log('fileName:', fileName);
    console.log('filePath:', filePath);
    console.log('arquivo existe?:', fs.existsSync(filePath));
    console.log('====================================');

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);

      console.log('Arquivo removido:', !fs.existsSync(filePath));
    } else {
      console.log('Arquivo não encontrado para remoção.');
    }

    await this.prisma.productVariantPhoto.delete({
      where: {
        id: photoId,
      },
    });

    const photosAfterDelete = await this.prisma.productVariantPhoto.findMany({
      where: {
        variantId,
      },
      orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
    });

    for (let index = 0; index < photosAfterDelete.length; index++) {
      const currentPhoto = photosAfterDelete[index];

      if (currentPhoto.ordem !== index) {
        await this.prisma.productVariantPhoto.update({
          where: {
            id: currentPhoto.id,
          },
          data: {
            ordem: index,
          },
        });
      }
    }

    return {
      success: true,
      message: 'Foto removida da variante com sucesso.',
    };
  }
}
