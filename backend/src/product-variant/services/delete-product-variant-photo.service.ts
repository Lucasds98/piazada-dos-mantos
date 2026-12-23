import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';

/**
 * Remove uma foto da variante: registro apagado e ordem reorganizada numa
 * transação; depois do commit, o objeto sai do R2 só se nada mais o
 * referencia. Caminhos antigos (/images) não são tocados.
 */
@Injectable()
export class DeleteProductVariantPhotoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly imageUpload: ImageUploadService,
  ) {}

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

    await this.prisma.$transaction(async (tx) => {
      await tx.productVariantPhoto.delete({
        where: {
          id: photoId,
        },
      });

      const restantes = await tx.productVariantPhoto.findMany({
        where: {
          variantId,
        },
        orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      });

      for (let index = 0; index < restantes.length; index++) {
        if (restantes[index].ordem !== index) {
          await tx.productVariantPhoto.update({
            where: {
              id: restantes[index].id,
            },
            data: {
              ordem: index,
            },
          });
        }
      }
    });

    await this.imageUpload.deleteUnreferenced([photo.url]);

    return {
      success: true,
      message: 'Foto removida da variante com sucesso.',
    };
  }
}
