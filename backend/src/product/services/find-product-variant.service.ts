import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FindProductVariantService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(productId: number) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
      },
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    return this.prisma.productVariant.findMany({
      where: {
        productId,
      },
      include: {
        sizes: {
          include: {
            size: true,
            estoque: true,
          },
          orderBy: {
            size: {
              ordem: 'asc',
            },
          },
        },
        images: {
          orderBy: {
            ordem: 'asc',
          },
        },
        photos: {
          orderBy: {
            ordem: 'asc',
          },
        },
        patches: {
          orderBy: {
            nome: 'asc',
          },
        },
      },
      orderBy: [
        {
          ordem: 'asc',
        },
        {
          id: 'asc',
        },
      ],
    });
  }

  async findOne(productId: number, variantId: number) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
      include: {
        product: true,
        sizes: {
          include: {
            size: true,
            estoque: true,
          },
          orderBy: {
            size: {
              ordem: 'asc',
            },
          },
        },
        images: {
          orderBy: {
            ordem: 'asc',
          },
        },
        photos: {
          orderBy: {
            ordem: 'asc',
          },
        },
        patches: {
          orderBy: {
            nome: 'asc',
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    return variant;
  }
}
