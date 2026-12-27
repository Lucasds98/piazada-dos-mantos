import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from '@nestjs/common';

import { FindAddressService } from '../../address/services/find-address.service';
import { FindCartService } from '../../cart/services/find-cart.service';
import { CartItemRulesValidator } from '../../cart/validators/cart-item-rules.validator';
import { CalculateShippingService } from './calculate-shipping.service';

const money = (value: number) => Number(value.toFixed(2));

@Injectable()
export class QuoteShippingService {
  constructor(
    private readonly findCartService: FindCartService,
    private readonly rules: CartItemRulesValidator,
    private readonly calculateShippingService: CalculateShippingService,
    private readonly findAddressService: FindAddressService,
  ) {}

  /**
   * Cotação a partir do carrinho do usuário: revalida os itens com as
   * regras do carrinho (preço atual do servidor) e calcula o frete até o
   * endereço cadastrado (checkout). Só com o CEP (carrinho), confere apenas a
   * cobertura, sem consultar a rota (consulta paga).
   * Não grava nada; o pedido recalcula tudo de novo na confirmação.
   */
  async execute(usuarioId: number, cep: string, enderecoId?: number) {
    // Endereço precisa ser do próprio usuário (senão 404)
    const endereco = enderecoId
      ? await this.findAddressService.findOwned(usuarioId, enderecoId)
      : undefined;

    if (endereco && endereco.cep.replace(/\D/g, '') !== cep) {
      throw new ConflictException(
        'O endereço de entrega foi alterado. Atualize a página e calcule o frete novamente.',
      );
    }

    const cart = await this.findCartService.execute(usuarioId);

    if (!cart.id || !cart.items.length) {
      throw new BadRequestException('Seu carrinho está vazio.');
    }

    let subtotal = 0;

    for (const item of cart.items) {
      // ProductMapper é tipado como any: converte explicitamente
      const nome: unknown = item.product?.nome;
      const nomeProduto = typeof nome === 'string' ? nome : 'Produto';

      if (item.productId === null) {
        throw new ConflictException(
          `${nomeProduto}: este produto não está mais disponível. Remova-o do carrinho.`,
        );
      }

      try {
        const { price } = await this.rules.resolve({
          productId: item.productId,
          variantId: item.variantId,
          productSizeId: item.productSizeId,
          patchId: item.patchId,
          personalizacao: item.personalizacao,
          patchNome: item.patchNome,
          patchNumero: item.patchNumero,
          modoVenda: item.modoVenda,
        });

        subtotal += this.rules.totalOf(price.total, item.quantidade);
      } catch (error) {
        // Mesmo formato de erro do pedido: "Produto: mensagem"
        if (error instanceof HttpException) {
          const response = error.getResponse();
          const message =
            typeof response === 'object' && 'message' in response
              ? response.message
              : response;

          if (typeof message === 'string') {
            throw new HttpException(
              `${nomeProduto}: ${message}`,
              error.getStatus(),
            );
          }
        }

        throw error;
      }
    }

    if (!endereco) {
      return this.calculateShippingService.checkCoverage({
        cep,
        subtotal: money(subtotal),
      });
    }

    return this.calculateShippingService.execute({
      cliente: { usuarioId, origem: 'cotacao' },
      cep,
      subtotal: money(subtotal),
      itens: cart.items.reduce((sum, item) => sum + item.quantidade, 0),
      endereco,
    });
  }
}
