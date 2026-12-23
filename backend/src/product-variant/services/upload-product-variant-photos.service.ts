import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';
import { UploadedImageFile } from '../../storage/image-upload.rules';

/** Quantidade por envio (a mesma do FilesInterceptor do controller). */
export const VARIANT_PHOTOS_MAX = 10;

/**
 * Substitui as fotos da variante, com a mesma ordem segura das imagens:
 * envio ao R2 → troca dos registros em transação → remoção, depois do
 * commit, só das fotos antigas que nada mais referencia.
 */
@Injectable()
export class UploadProductVariantPhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly imageUpload: ImageUploadService,
  ) {}

  async execute(
    productId: number,
    variantId: number,
    files: UploadedImageFile[],
  ) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
      select: { id: true },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    const urls = await this.imageUpload.uploadAll(files, {
      prefix: `variantes/${variantId}/fotos`,
      maxCount: VARIANT_PHOTOS_MAX,
      vazio: 'Nenhuma foto foi enviada.',
    });

    let antigas: string[];

    try {
      antigas = await this.prisma.$transaction(async (tx) => {
        const atuais = await tx.productVariantPhoto.findMany({
          where: { variantId },
          select: { url: true },
        });

        await tx.productVariantPhoto.deleteMany({ where: { variantId } });

        await tx.productVariantPhoto.createMany({
          data: urls.map((url, index) => ({
            variantId,
            url,
            ordem: index,
          })),
        });

        return atuais.map((foto) => foto.url);
      });
    } catch (error) {
      await this.imageUpload.discard(urls);
      throw error;
    }

    await this.imageUpload.deleteUnreferenced(
      antigas.filter((url) => !urls.includes(url)),
    );

    return {
      success: true,
      variantId,
      total: urls.length,
      files: urls,
    };
  }
}
