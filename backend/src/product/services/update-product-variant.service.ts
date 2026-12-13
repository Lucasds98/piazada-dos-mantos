import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ProductVariantModel } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdateProductVariantDto } from '../dto/update-product-variant.dto';
import { ProductVariantRulesValidator } from '../validators/product-variant-rules.validator';

@Injectable()
export class UpdateProductVariantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rules: ProductVariantRulesValidator,
  ) {}

  async execute(
    productId: number,
    variantId: number,
    data: UpdateProductVariantDto,
  ) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
      },
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    /*
     * Modelo final da variante após a alteração.
     */
    const finalModel = data.modelo ?? variant.modelo;

    /*
     * RETRO é exclusivo.
     */
    if (finalModel === ProductVariantModel.RETRO) {
      const otherVariants = await this.prisma.productVariant.count({
        where: {
          productId,
          id: {
            not: variantId,
          },
        },
      });

      if (otherVariants > 0) {
        throw new BadRequestException(
          'A variante RETRO é exclusiva e não pode coexistir com outros modelos.',
        );
      }
    }

    /*
     * Se já existe uma RETRO, nenhum outro modelo
     * pode ser utilizado.
     */
    if (finalModel !== ProductVariantModel.RETRO) {
      const retroVariant = await this.prisma.productVariant.findFirst({
        where: {
          productId,
          id: {
            not: variantId,
          },
          modelo: ProductVariantModel.RETRO,
        },
      });

      if (retroVariant) {
        throw new BadRequestException(
          'Não é possível utilizar outro modelo porque este produto possui uma variante RETRO.',
        );
      }
    }

    /*
     * Prazo da encomenda: independente da disponibilidade (legado).
     * undefined mantém; null remove — mas não enquanto houver tamanho que
     * aceita encomenda (ele ficaria sem prazo para o cliente).
     */
    const prazoDias: number | null | undefined = data.prazoDias;

    if (prazoDias === null && variant.prazoDias !== null) {
      const aceitamEncomenda = await this.prisma.productVariantSize.count({
        where: {
          variantId,
          aceitaEncomenda: true,
        },
      });

      if (aceitamEncomenda > 0) {
        throw new BadRequestException(
          'Informe o prazo da encomenda: há tamanhos desta versão que aceitam encomenda.',
        );
      }
    }

    /*
     * Estado final da variante para as regras de negócio.
     * Variante inativa mantém os dados existentes sem exigir preço/SKU.
     */
    const finalActive = data.ativo ?? variant.ativo;
    const finalSleeve = data.manga ?? variant.manga;
    const finalPrice =
      data.preco !== undefined
        ? data.preco
        : variant.preco === null
          ? null
          : Number(variant.preco);

    let sku: string | undefined;

    if (data.sku !== undefined) {
      sku = this.rules.normalizeSku(data.sku);

      await this.rules.ensureSkuAvailable(sku, variantId);
    } else if (finalActive) {
      this.rules.normalizeSku(variant.sku);
    }

    this.rules.ensurePriceForActive(finalActive, finalPrice);

    await this.rules.ensureUniqueModelAndSleeve({
      productId,
      modelo: finalModel,
      manga: finalSleeve,
      ativo: finalActive,
      ignoreVariantId: variantId,
    });

    /*
     * Atualiza somente os campos enviados.
     */
    const updatedVariant = await this.prisma.productVariant.update({
      where: {
        id: variantId,
      },

      data: {
        ...(data.nome !== undefined && {
          nome: data.nome,
        }),

        ...(sku !== undefined && {
          sku,
        }),

        ...(data.modelo !== undefined && {
          modelo: data.modelo,
        }),

        ...(data.descricao !== undefined && {
          descricao: data.descricao,
        }),

        ...(data.preco !== undefined && {
          preco: data.preco,
        }),

        ...(data.manga !== undefined && {
          manga: data.manga,
        }),

        ...(data.disponibilidade !== undefined && {
          disponibilidade: data.disponibilidade,
        }),

        ...(prazoDias !== undefined && {
          prazoDias,
        }),

        ...(data.ativo !== undefined && {
          ativo: data.ativo,
        }),

        ...(data.ordem !== undefined && {
          ordem: data.ordem,
        }),
      },
    });

    return updatedVariant;
  }
}
