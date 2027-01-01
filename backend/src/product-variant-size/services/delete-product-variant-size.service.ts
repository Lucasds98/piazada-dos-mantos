import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteProductVariantSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(productId: number, variantId: number, variantSizeId: number) {
    const variantSize = await this.prisma.productVariantSize.findFirst({
      where: {
        id: variantSizeId,
        variantId,
        variant: {
          productId,
          product: {
            deletedAt: null,
          },
        },
      },
      include: {
        estoque: true,
        _count: { select: { CartItem: true, OrderItem: true } },
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho não encontrado na variante.');
    }

    if (
      variantSize.estoque &&
      (variantSize.estoque.quantidade > 0 || variantSize.estoque.reservado > 0)
    ) {
      throw new ConflictException(
        'Não é possível remover um tamanho que possui estoque ou quantidade reservada.',
      );
    }

    // Pedidos e carrinhos apontam para este registro (FK RESTRICT)
    if (variantSize._count.OrderItem > 0 || variantSize._count.CartItem > 0) {
      throw new ConflictException(
        'Não é possível remover um tamanho que já está em pedidos ou carrinhos. Deixe o estoque em 0 e desmarque "Aceita encomenda" para parar de vendê-lo.',
      );
    }

    await this.prisma.productVariantSize.delete({
      where: {
        id: variantSizeId,
      },
    });

    return {
      success: true,
      message: 'Tamanho removido da variante com sucesso.',
    };
  }
}
