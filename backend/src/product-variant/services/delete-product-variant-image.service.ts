import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';

/**
 * Remove uma imagem da variante: registro apagado e principal/ordem
 * reorganizados numa transação; depois do commit, o objeto sai do R2 só se
 * nada mais o referencia (pedidos guardam a URL no histórico). Caminhos
 * antigos (/images) não são tocados.
 */
@Injectable()
export class DeleteProductVariantImageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly imageUpload: ImageUploadService,
  ) {}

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

    await this.prisma.$transaction(async (tx) => {
      await tx.variantImage.delete({
        where: {
          id: imageId,
        },
      });

      const restantes = await tx.variantImage.findMany({
        where: {
          variantId,
        },
        orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      });

      // Se a imagem removida era a principal, a primeira restante assume
      const temPrincipal = restantes.some((item) => item.principal);

      for (let index = 0; index < restantes.length; index++) {
        const atual = restantes[index];
        const principal =
          atual.principal || (!temPrincipal && image.principal && index === 0);

        if (atual.ordem !== index || atual.principal !== principal) {
          await tx.variantImage.update({
            where: {
              id: atual.id,
            },
            data: {
              ordem: index,
              principal,
            },
          });
        }
      }
    });

    await this.imageUpload.deleteUnreferenced([image.url]);

    return {
      success: true,
      message: 'Imagem removida da variante com sucesso.',
    };
  }
}
