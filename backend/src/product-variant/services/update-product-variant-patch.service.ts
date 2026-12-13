import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateProductVariantPatchDto } from '../dto/update-product-variant-patch.dto';

@Injectable()
export class UpdateProductVariantPatchService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    productId: number,
    variantId: number,
    patchId: number,
    data: UpdateProductVariantPatchDto,
  ) {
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

    return this.prisma.productPatch.update({
      where: {
        id: patchId,
      },
      data: {
        ...(data.nome !== undefined && {
          nome: data.nome,
        }),
        ...(data.preco !== undefined && {
          preco: data.preco,
        }),
        ...(data.ativo !== undefined && {
          ativo: data.ativo,
        }),
      },
    });
  }
}
