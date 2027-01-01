import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { tamanhoDaGradeDoProduto } from '../../size/size-grade';

import { ProductMapper } from '../mapper/product.mapper';

@Injectable()
export class FindProductService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(teamId?: number) {
    const products = await this.prisma.product.findMany({
      where: {
        deletedAt: null,
        ...(teamId !== undefined && { teamId }),
      },
      include: {
        brand: true,
        category: true,
        team: {
          include: {
            league: {
              include: {
                country: true,
              },
            },
          },
        },
        season: true,
        competition: true,
        supplier: true,
        images: {
          orderBy: {
            ordem: 'asc',
          },
        },

        // Versões ativas na ordem da página do produto, somente com o preço
        // base (ProductVariant.preco) e a imagem principal. A imagem da
        // primeira versão é a capa nas listagens (as imagens do produto
        // ficam como legado)
        variants: {
          where: {
            ativo: true,
          },
          orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            preco: true,
            images: {
              orderBy: [{ principal: 'desc' }, { ordem: 'asc' }, { id: 'asc' }],
              take: 1,
              select: {
                url: true,
              },
            },
          },
        },
      },
      orderBy: {
        nome: 'asc',
      },
    });

    return ProductMapper.toList(products);
  }

  async findOne(id: number) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        brand: true,
        category: true,
        team: {
          include: {
            league: {
              include: {
                country: true,
              },
            },
          },
        },
        season: true,
        competition: true,
        supplier: true,

        images: {
          orderBy: {
            ordem: 'asc',
          },
        },

        variants: {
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
              orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
            },

            photos: {
              orderBy: {
                ordem: 'asc',
              },
            },

            patches: {
              where: {
                ativo: true,
              },
              orderBy: {
                nome: 'asc',
              },
            },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    // Só a grade do tipo do produto (tamanhos da outra grade ficam guardados
    // quando o tipo muda, mas não são vendidos)
    return ProductMapper.toResponse({
      ...product,
      variants: product.variants.map((variant) => ({
        ...variant,
        sizes: variant.sizes.filter(({ size }) =>
          tamanhoDaGradeDoProduto(size, product.tipo),
        ),
      })),
    });
  }
}
