import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { FindCartService } from './find-cart.service';

@Injectable()
export class ClearCartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly findCartService: FindCartService,
  ) {}

  /** Esvazia o carrinho do usuário (o carrinho em si é mantido). */
  async execute(usuarioId: number) {
    await this.prisma.cartItem.deleteMany({
      where: {
        cart: {
          usuarioId,
        },
      },
    });

    return this.findCartService.executeWithCurrentPrices(usuarioId);
  }
}
