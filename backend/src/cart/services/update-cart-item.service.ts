import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductAvailability } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdateCartItemDto } from '../dto/update-cart-item.dto';
import { CartItemRulesValidator } from '../validators/cart-item-rules.validator';
import { FindCartService } from './find-cart.service';

@Injectable()
export class UpdateCartItemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rules: CartItemRulesValidator,
    private readonly findCartService: FindCartService,
  ) {}

  /**
   * Altera quantidade e/ou opções (patch, personalização) de um item do
   * carrinho do usuário, recalculando o preço e o modo de venda da mesma
   * forma que ao adicionar (ex.: ligar a personalização passa a linha para
   * sob encomenda; quantidade acima do estoque divide pronta entrega + sob
   * encomenda). Partes iguais a outra linha são unificadas.
   */
  async execute(usuarioId: number, itemId: number, data: UpdateCartItemDto) {
    // O item precisa pertencer ao carrinho do usuário autenticado
    const item = await this.prisma.cartItem.findFirst({
      where: {
        id: itemId,
        cart: {
          usuarioId,
        },
      },
    });

    if (!item) {
      throw new NotFoundException('Item não encontrado no carrinho.');
    }

    if (item.productId === null) {
      throw new ConflictException(
        'Este produto não está mais disponível. Remova-o do carrinho.',
      );
    }

    const personalizacao = data.personalizacao ?? item.personalizacao;

    // Sem nome/número na requisição, mantém os atuais (ou limpa se a
    // personalização foi desligada)
    const explicit =
      data.patchNome !== undefined || data.patchNumero !== undefined;

    const selection = {
      productId: item.productId,
      variantId: item.variantId,
      productSizeId: item.productSizeId,
      patchId: data.patchId !== undefined ? data.patchId : item.patchId,
      personalizacao,
      ...this.rules.normalizePersonalization(
        personalizacao,
        data.patchNome !== undefined ? data.patchNome : item.patchNome,
        data.patchNumero !== undefined ? data.patchNumero : item.patchNumero,
        explicit,
      ),
    };

    const quantidade = data.quantidade ?? item.quantidade;

    // Preço sempre recalculado (pode ter mudado desde a inclusão)
    const { variantSize, price } = await this.rules.resolveSelection(selection);

    try {
      await this.prisma.$transaction(async (tx) => {
        const split = await this.rules.allocate(tx, {
          cartId: item.cartId,
          variantSize,
          quantidade,
          personalizacao,
          ignoreItemIds: [item.id],
        });

        // O modo atual da linha é reaproveitado primeiro (mantém o id)
        const parts: [ProductAvailability, number][] = (
          [
            [ProductAvailability.PRONTA_ENTREGA, split.prontaEntrega],
            [ProductAvailability.SOB_ENCOMENDA, split.sobEncomenda],
          ] as [ProductAvailability, number][]
        )
          .filter(([, parte]) => parte > 0)
          .sort(
            ([a], [b]) =>
              Number(b === item.modoVenda) - Number(a === item.modoVenda),
          );

        let reused = false;

        for (const [modoVenda, parte] of parts) {
          const line = { ...selection, modoVenda };

          const duplicate = await tx.cartItem.findFirst({
            where: {
              cartId: item.cartId,
              id: {
                not: item.id,
              },
              ...line,
            },
          });

          const total = (duplicate?.quantidade ?? 0) + parte;

          this.rules.ensureLineMax(total);

          const valores = {
            quantidade: total,
            valorUnitario: price.total,
            valorTotal: this.rules.totalOf(price.total, total),
          };

          if (duplicate) {
            await tx.cartItem.update({
              where: {
                id: duplicate.id,
              },
              data: valores,
            });
          } else if (!reused) {
            await tx.cartItem.update({
              where: {
                id: item.id,
              },
              data: {
                ...line,
                ...valores,
              },
            });

            reused = true;
          } else {
            await tx.cartItem.create({
              data: {
                cartId: item.cartId,
                ...line,
                ...valores,
              },
            });
          }
        }

        // Toda a quantidade foi para outras linhas: a original sai
        if (!reused) {
          await tx.cartItem.delete({
            where: {
              id: item.id,
            },
          });
        }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2003' || error.code === 'P2025')
      ) {
        throw new ConflictException(
          'Este item foi alterado ou não está mais disponível. Atualize a página e tente novamente.',
        );
      }

      throw error;
    }

    return this.findCartService.executeWithCurrentPrices(usuarioId);
  }
}
