import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateFavoriteDto } from '../dto/create-favorite.dto';
import { FAVORITE_INCLUDE, FavoriteMapper } from '../favorite.mapper';

@Injectable()
export class CreateFavoriteService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Favorita o produto para o usuário autenticado.
   * Idempotente: se já estiver favoritado, devolve o favorito existente.
   */
  async execute(usuarioId: number, data: CreateFavoriteDto) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: data.productId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    const where = {
      usuarioId_productId: {
        usuarioId,
        productId: product.id,
      },
    };

    const existing = await this.prisma.favorite.findUnique({
      where,
      include: FAVORITE_INCLUDE,
    });

    if (existing) {
      return { created: false, favorite: FavoriteMapper.toResponse(existing) };
    }

    try {
      const favorite = await this.prisma.favorite.create({
        data: {
          usuarioId,
          productId: product.id,
        },
        include: FAVORITE_INCLUDE,
      });

      return { created: true, favorite: FavoriteMapper.toResponse(favorite) };
    } catch (error) {
      // Requisições simultâneas: a constraint única já criou o favorito
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const favorite = await this.prisma.favorite.findUniqueOrThrow({
          where,
          include: FAVORITE_INCLUDE,
        });

        return {
          created: false,
          favorite: FavoriteMapper.toResponse(favorite),
        };
      }

      throw error;
    }
  }
}
