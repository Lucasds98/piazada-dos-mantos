import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteFavoriteService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Remove o favorito pelo par (usuário autenticado, produto).
   * Idempotente: se não existir, responde sucesso sem remover nada.
   */
  async execute(usuarioId: number, productId: number) {
    const { count } = await this.prisma.favorite.deleteMany({
      where: {
        usuarioId,
        productId,
      },
    });

    return {
      success: true,
      productId,
      removed: count > 0,
    };
  }
}
