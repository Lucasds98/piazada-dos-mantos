import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { PriceCalculationService } from '../../settings/price-calculation.service';
import { CART_INCLUDE, CartMapper } from '../cart.mapper';
import { CartItemRulesValidator } from '../validators/cart-item-rules.validator';

type Db = PrismaService | Prisma.TransactionClient;

type CartItemResponse = ReturnType<typeof CartMapper.toItemResponse>;

@Injectable()
export class FindCartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly priceCalculationService: PriceCalculationService,
    private readonly rules: CartItemRulesValidator,
  ) {}

  /** Carrinho do usuário autenticado (vazio se ainda não existir). */
  async execute(usuarioId: number) {
    const cart = await this.prisma.cart.findUnique({
      where: {
        usuarioId,
      },
      include: CART_INCLUDE,
    });

    return CartMapper.toResponse(cart);
  }

  /**
   * Carrinho para as telas: acrescenta o preço ATUAL de cada item (mesmo
   * cálculo oficial do pedido) sem alterar o valor gravado (valorUnitario,
   * valorTotal e subtotal continuam iguais). Cotação e pedido usam `execute`
   * e fazem o próprio cálculo.
   */
  async executeWithCurrentPrices(usuarioId: number) {
    const cart = await this.execute(usuarioId);

    const items = await Promise.all(
      cart.items.map((item) => this.withCurrentPrice(item)),
    );

    // Só quando todos os itens têm preço atual (senão null)
    const subtotalAtual = items.every((item) => item.valorTotalAtual !== null)
      ? Number(
          items
            .reduce((sum, item) => sum + (item.valorTotalAtual ?? 0), 0)
            .toFixed(2),
        )
      : null;

    return { ...cart, items, subtotalAtual };
  }

  private async withCurrentPrice(item: CartItemResponse) {
    const semPrecoAtual = {
      ...item,
      valorUnitarioAtual: null,
      valorTotalAtual: null,
      precoAlterado: false,
    };

    // Indisponível (inclusive oferta inativa, que o cálculo não verifica)
    if (item.indisponivel || item.productId === null) return semPrecoAtual;

    try {
      const price = await this.priceCalculationService.execute({
        productId: item.productId,
        variantId: item.variantId,
        productSizeId: item.productSizeId,
        patchId: item.patchId ?? undefined,
        personalizacao: item.personalizacao,
      });

      return {
        ...item,
        valorUnitarioAtual: price.total,
        valorTotalAtual: this.rules.totalOf(price.total, item.quantidade),
        precoAlterado: price.total !== item.valorUnitario,
      };
    } catch (error) {
      // Impossível recalcular (ex.: oferta sem preço): sem valor atual
      if (error instanceof HttpException) return semPrecoAtual;

      throw error;
    }
  }

  /** Um carrinho por usuário (Cart.usuarioId é único). */
  async getOrCreate(db: Db, usuarioId: number) {
    try {
      return await db.cart.upsert({
        where: {
          usuarioId,
        },
        create: {
          usuarioId,
        },
        update: {},
      });
    } catch (error) {
      // Criação simultânea: o outro request já criou o carrinho
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return db.cart.findUniqueOrThrow({
          where: {
            usuarioId,
          },
        });
      }

      throw error;
    }
  }
}
