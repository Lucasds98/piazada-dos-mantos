import { Prisma } from '@prisma/client';

import { ProductMapper } from '../product/mapper/product.mapper';

/**
 * Dados do produto necessários para montar o card na loja
 * (mesmas relações usadas pela listagem pública de produtos).
 */
export const FAVORITE_PRODUCT_INCLUDE = {
  category: true,
  season: true,
  team: {
    include: {
      league: {
        include: {
          country: true,
        },
      },
    },
  },
  images: {
    orderBy: {
      ordem: 'asc',
    },
  },
} satisfies Prisma.ProductInclude;

export const FAVORITE_INCLUDE = {
  product: {
    include: FAVORITE_PRODUCT_INCLUDE,
  },
} satisfies Prisma.FavoriteInclude;

export type FavoriteWithProduct = Prisma.FavoriteGetPayload<{
  include: typeof FAVORITE_INCLUDE;
}>;

export class FavoriteMapper {
  static toResponse(favorite: FavoriteWithProduct) {
    return {
      id: favorite.id,
      productId: favorite.productId,
      createdAt: favorite.createdAt,
      product: ProductMapper.toResponse(favorite.product),
    };
  }
}
