import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductVariantPatchDto } from '../dto/create-product-variant-patch.dto';

@Injectable()
export class CreateProductVariantPatchService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    productId: number,
    variantId: number,
    data: CreateProductVariantPatchDto,
  ) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    return this.prisma.productPatch.create({
      data: {
        variantId,
        nome: data.nome,
        preco: data.preco,
        ativo: data.ativo ?? true,
      },
    });
  }
}
