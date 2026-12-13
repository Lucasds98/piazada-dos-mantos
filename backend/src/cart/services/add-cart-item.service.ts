import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, ProductAvailability } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { AddCartItemDto } from '../dto/add-cart-item.dto';
import { CartItemRulesValidator } from '../validators/cart-item-rules.validator';
import { FindCartService } from './find-cart.service';

@Injectable()
export class AddCartItemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rules: CartItemRulesValidator,
    private readonly findCartService: FindCartService,
  ) {}

  /**
   * Adiciona um item ao carrinho do usuário. O modo de venda é calculado no
   * servidor por tamanho: primeiro as unidades físicas livres (pronta
   * entrega); o restante sob encomenda, se o tamanho aceitar. Pedido acima do
   * estoque vira duas linhas. Cada parte soma na linha com exatamente a
   * mesma escolha e o mesmo modo, se existir.
   */
  async execute(usuarioId: number, data: AddCartItemDto) {
    const personalizacao = data.personalizacao ?? false;
    const quantidade = data.quantidade ?? 1;

    const selection = {
      productId: data.productId,
      variantId: data.variantId,
      productSizeId: data.productSizeId,
      patchId: data.patchId ?? null,
      personalizacao,
      ...this.rules.normalizePersonalization(
        personalizacao,
        data.patchNome,
        data.patchNumero,
      ),
    };

    const { variantSize, price } = await this.rules.resolveSelection(selection);

    try {
      await this.prisma.$transaction(async (tx) => {
        const cart = await this.findCartService.getOrCreate(tx, usuarioId);

        const split = await this.rules.allocate(tx, {
          cartId: cart.id,
          variantSize,
          quantidade,
          personalizacao,
          ignoreItemIds: [],
        });

        const parts: [ProductAvailability, number][] = [
          [ProductAvailability.PRONTA_ENTREGA, split.prontaEntrega],
          [ProductAvailability.SOB_ENCOMENDA, split.sobEncomenda],
        ];

        for (const [modoVenda, parte] of parts) {
          if (parte === 0) continue;

          const line = { ...selection, modoVenda };

          const existing = await tx.cartItem.findFirst({
            where: {
              cartId: cart.id,
              ...line,
            },
          });

          const total = (existing?.quantidade ?? 0) + parte;

          this.rules.ensureLineMax(total);

          const valores = {
            quantidade: total,
            valorUnitario: price.total,
            valorTotal: this.rules.totalOf(price.total, total),
          };

          if (existing) {
            await tx.cartItem.update({
              where: {
                id: existing.id,
              },
              data: valores,
            });
          } else {
            await tx.cartItem.create({
              data: {
                cartId: cart.id,
                ...line,
                ...valores,
              },
            });
          }
        }
      });
    } catch (error) {
      // Produto/tamanho/patch removido entre a validação e a gravação
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Este item não está mais disponível. Atualize a página e tente novamente.',
        );
      }

      throw error;
    }

    return this.findCartService.executeWithCurrentPrices(usuarioId);
  }
}
