import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { StoreSettingsService } from './store-settings.service';

interface CalculateProductPriceParams {
  productId: number;
  variantId: number;
  productSizeId: number;
  patchId?: number;
  personalizacao?: boolean;
}

interface CalculateProductPriceOptions {
  /**
   * Recusa personalização em tamanho que não aceita encomenda (cotação da
   * loja): personalização só é vendida sob encomenda. O carrinho/pedido
   * aplicam a mesma regra no CartItemRulesValidator e usam o cálculo sem
   * esta opção (inclusive para exibir itens já gravados).
   */
  validarPersonalizacao?: boolean;
}

@Injectable()
export class PriceCalculationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeSettingsService: StoreSettingsService,
  ) {}

  private roundMoney(value: number): number {
    return Number(value.toFixed(2));
  }

  async execute(
    params: CalculateProductPriceParams,
    options: CalculateProductPriceOptions = {},
  ) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: params.variantId,
        productId: params.productId,
        product: {
          deletedAt: null,
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada para este produto.');
    }

    if (variant.preco === null) {
      throw new BadRequestException('A variante não possui preço configurado.');
    }

    const variantSize = await this.prisma.productVariantSize.findUnique({
      where: {
        id: params.productSizeId,
      },
      include: {
        size: true,
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho da variante não encontrado.');
    }

    if (variantSize.variantId !== params.variantId) {
      throw new BadRequestException(
        'O tamanho informado não pertence à variante.',
      );
    }

    // Mesma regra do carrinho: personalização só sob encomenda, ou seja,
    // em tamanho que aceita encomenda
    if (
      options.validarPersonalizacao &&
      params.personalizacao &&
      !variantSize.aceitaEncomenda
    ) {
      throw new BadRequestException(
        'Personalização disponível somente para produtos sob encomenda.',
      );
    }

    const precoBase = Number(variant.preco);

    let adicionalTamanho = 0;
    let adicionalPatch = 0;
    let adicionalPersonalizacao = 0;

    // Definido no próprio tamanho (nunca pela posição na grade): valor
    // próprio ou, sem ele, o padrão das configurações
    if (variantSize.size.especial) {
      adicionalTamanho =
        variantSize.size.adicional !== null
          ? Number(variantSize.size.adicional)
          : await this.storeSettingsService.getSpecialSizePrice();
    }

    if (params.patchId) {
      const patch = await this.prisma.productPatch.findFirst({
        where: {
          id: params.patchId,
          variantId: params.variantId,
          ativo: true,
        },
      });

      if (!patch) {
        throw new NotFoundException('Patch não encontrado ou está inativo.');
      }

      adicionalPatch = Number(patch.preco);
    }

    if (params.personalizacao) {
      adicionalPersonalizacao =
        await this.storeSettingsService.getPersonalizationPrice();
    }

    const total =
      precoBase + adicionalTamanho + adicionalPatch + adicionalPersonalizacao;

    return {
      precoBase: this.roundMoney(precoBase),
      adicionalTamanho: this.roundMoney(adicionalTamanho),
      adicionalPatch: this.roundMoney(adicionalPatch),
      adicionalPersonalizacao: this.roundMoney(adicionalPersonalizacao),
      total: this.roundMoney(total),
    };
  }
}
