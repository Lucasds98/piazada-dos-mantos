import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { FindCartService } from './find-cart.service';

@Injectable()
export class RemoveCartItemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly findCartService: FindCartService,
  ) {}

  /** Remove um item, somente se ele pertencer ao carrinho do usuário. */
  async execute(usuarioId: number, itemId: number) {
    const { count } = await this.prisma.cartItem.deleteMany({
      where: {
        id: itemId,
        cart: {
          usuarioId,
        },
      },
    });

    if (!count) {
      throw new NotFoundException('Item não encontrado no carrinho.');
    }

    return this.findCartService.executeWithCurrentPrices(usuarioId);
  }
}
