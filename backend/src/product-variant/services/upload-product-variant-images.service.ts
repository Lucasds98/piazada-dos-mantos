import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';
import { UploadedImageFile } from '../../storage/image-upload.rules';

/** Quantidade por envio (a mesma do FilesInterceptor do controller). */
export const VARIANT_IMAGES_MAX = 5;

/**
 * Substitui as imagens da variante (a primeira vira a principal).
 *
 * Ordem segura: as novas imagens vão para o R2 primeiro; os registros são
 * trocados numa transação; só depois do commit as imagens antigas são
 * removidas do bucket, e apenas as que nada mais referencia (pedidos
 * guardam a URL da imagem no histórico). Falha no envio ou na transação
 * remove as novas e mantém as antigas.
 */
@Injectable()
export class UploadProductVariantImagesService {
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
      prefix: `variantes/${variantId}/imagens`,
      maxCount: VARIANT_IMAGES_MAX,
      vazio: 'Nenhuma imagem foi enviada.',
    });

    let antigas: string[];

    try {
      antigas = await this.prisma.$transaction(async (tx) => {
        const atuais = await tx.variantImage.findMany({
          where: { variantId },
          select: { url: true },
        });

        await tx.variantImage.deleteMany({ where: { variantId } });

        await tx.variantImage.createMany({
          data: urls.map((url, index) => ({
            variantId,
            url,
            ordem: index,
            principal: index === 0,
          })),
        });

        return atuais.map((imagem) => imagem.url);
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
