import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { FAVORITE_INCLUDE, FavoriteMapper } from '../favorite.mapper';

@Injectable()
export class FindFavoriteService {
  constructor(private readonly prisma: PrismaService) {}

  /** Favoritos do usuário, sem produtos excluídos (soft delete). */
  async findAll(usuarioId: number) {
    const favorites = await this.prisma.favorite.findMany({
      where: {
        usuarioId,
        product: {
          deletedAt: null,
        },
      },
      include: FAVORITE_INCLUDE,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return favorites.map((favorite) => FavoriteMapper.toResponse(favorite));
  }
}
