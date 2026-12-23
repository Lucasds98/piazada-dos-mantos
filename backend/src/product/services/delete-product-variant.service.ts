import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';

@Injectable()
export class DeleteProductVariantService {
  private readonly logger = new Logger(DeleteProductVariantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly imageUpload: ImageUploadService,
  ) {}

  async execute(productId: number, variantId: number) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
      include: {
        images: { select: { url: true } },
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

    /*
     * Registros que impedem a exclusão física (FK RESTRICT) ou que
     * indicam uso da variante. Nesses casos, a variante deve ser desativada.
     */
    const [patches, photos, cartItems, orderItems, reservedStocks] =
      await Promise.all([
        this.prisma.productPatch.count({ where: { variantId } }),
        this.prisma.productVariantPhoto.count({ where: { variantId } }),
        this.prisma.cartItem.count({ where: { variantId } }),
        this.prisma.orderItem.count({ where: { variantId } }),
        this.prisma.stock.count({
          where: {
            variantSize: { variantId },
            reservado: { gt: 0 },
          },
        }),
      ]);

    const dependencies = [
      patches && `${patches} patch(es)`,
      photos && `${photos} foto(s)`,
      cartItems && `${cartItems} item(ns) de carrinho`,
      orderItems && `${orderItems} item(ns) de pedido`,
      reservedStocks && `${reservedStocks} tamanho(s) com estoque reservado`,
    ].filter(Boolean);

    if (dependencies.length) {
      throw new ConflictException(
        `Não é possível excluir a variante porque ela possui ${dependencies.join(', ')}. Desative a variante em vez de excluí-la.`,
      );
    }

    // Mesma estrutura de pastas usada no upload das imagens da variante
    const variantDir = path.resolve(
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

    await this.prisma.productVariant.delete({
      where: {
        id: variantId,
      },
    });

    // Só depois da exclusão confirmada no banco: remove a pasta da variante
    const filesRemoved = await this.removeVariantFolder(variantDir, variantId);

    // Imagens da variante no R2 (as do banco saíram em cascata); mantém as
    // que ainda forem referenciadas por outro registro ou pedido
    await this.imageUpload.deleteUnreferenced(
      variant.images.map((image) => image.url),
    );

    return {
      success: true,
      message: 'Variante removida com sucesso.',
      filesRemoved,
    };
  }

  /**
   * Remove somente {folder}/variants/{variantId}. Falhas de filesystem não
   * desfazem a exclusão já confirmada no banco: são registradas no log.
   */
  private async removeVariantFolder(
    variantDir: string,
    variantId: number,
  ): Promise<boolean> {
    const isVariantFolder =
      path.basename(variantDir) === String(variantId) &&
      path.basename(path.dirname(variantDir)) === 'variants';

    if (!isVariantFolder) {
      this.logger.warn(
        `Pasta inesperada, não removida: ${variantDir} (variante ${variantId}).`,
      );
      return false;
    }

    try {
      await fs.promises.rm(variantDir, { recursive: true, force: true });
      return true;
    } catch (error) {
      this.logger.error(
        `Variante ${variantId} excluída, mas a pasta ${variantDir} não pôde ser removida: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
