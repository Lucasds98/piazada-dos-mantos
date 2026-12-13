import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { ProductVariantModel, SleeveType } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

/**
 * Regras de negócio compartilhadas entre criação e edição de variantes.
 */
@Injectable()
export class ProductVariantRulesValidator {
  constructor(private readonly prisma: PrismaService) {}

  /** SKU obrigatório: remove espaços e rejeita valor vazio. */
  normalizeSku(sku: string | null | undefined): string {
    const value = sku?.trim() ?? '';

    if (!value) {
      throw new BadRequestException('Informe o SKU da variante.');
    }

    return value;
  }

  /** SKU único entre todas as variantes (desconsidera a própria variante). */
  async ensureSkuAvailable(sku: string, ignoreVariantId?: number) {
    const existing = await this.prisma.productVariant.findFirst({
      where: {
        sku,
        ...(ignoreVariantId !== undefined && {
          id: { not: ignoreVariantId },
        }),
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Já existe uma variante com este SKU.');
    }
  }

  /** Variante ativa precisa de preço maior que zero. */
  ensurePriceForActive(ativo: boolean, preco: number | null | undefined) {
    if (!ativo) return;

    if (preco === null || preco === undefined || !(Number(preco) > 0)) {
      throw new BadRequestException(
        'Informe um preço maior que zero para variantes ativas.',
      );
    }
  }

  /**
   * Não permite duas variantes ativas do mesmo produto com o mesmo
   * modelo + manga (desconsidera a própria variante na edição).
   */
  async ensureUniqueModelAndSleeve(params: {
    productId: number;
    modelo: ProductVariantModel;
    manga: SleeveType;
    ativo: boolean;
    ignoreVariantId?: number;
  }) {
    if (!params.ativo) return;

    const conflict = await this.prisma.productVariant.findFirst({
      where: {
        productId: params.productId,
        modelo: params.modelo,
        manga: params.manga,
        ativo: true,
        ...(params.ignoreVariantId !== undefined && {
          id: { not: params.ignoreVariantId },
        }),
      },
      select: { id: true, nome: true },
    });

    if (conflict) {
      throw new ConflictException(
        `Já existe uma variante ativa com modelo ${params.modelo} e manga ${params.manga} neste produto ("${conflict.nome}").`,
      );
    }
  }
}
