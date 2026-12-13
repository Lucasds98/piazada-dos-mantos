import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteProductVariantPatchService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(productId: number, variantId: number, patchId: number) {
    const patch = await this.prisma.productPatch.findFirst({
      where: {
        id: patchId,
        variantId,
        variant: {
          productId,
          product: {
            deletedAt: null,
          },
        },
      },
    });

    if (!patch) {
      throw new NotFoundException('Patch não encontrado na variante.');
    }

    await this.prisma.productPatch.delete({
      where: {
        id: patchId,
      },
    });

    return {
      success: true,
      message: 'Patch removido da variante com sucesso.',
    };
  }
}
