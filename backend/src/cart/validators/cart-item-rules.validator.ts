import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductAvailability } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  availableStock,
  splitQuantity,
} from '../../product-variant-size/sale-mode';
import { tamanhoDaGradeDoProduto } from '../../size/size-grade';
import { PriceCalculationService } from '../../settings/price-calculation.service';
import { MAX_CART_ITEM_QUANTITY } from '../dto/add-cart-item.dto';

type Db = PrismaService | Prisma.TransactionClient;

/** Escolha do cliente para uma linha do carrinho (sem o modo de venda). */
export interface CartItemSelection {
  productId: number;
  variantId: number;
  productSizeId: number;
  patchId: number | null;
  personalizacao: boolean;
  patchNome: string | null;
  patchNumero: string | null;
}

/** Linha gravada: a escolha + o modo de venda (parte da identidade). */
export type CartLineSelection = CartItemSelection & {
  modoVenda: ProductAvailability;
};

const PERSONALIZACAO_NAO_PERMITIDA =
  'Personalização disponível somente para produtos sob encomenda.';

/**
 * Regras compartilhadas entre adicionar/alterar itens do carrinho e criar o
 * pedido: consistência Produto → Variante → Tamanho → Patch, personalização,
 * preço (sempre calculado no servidor) e modo de venda por tamanho
 * (estoque disponível + aceitaEncomenda; ver product-variant-size/sale-mode).
 */
@Injectable()
export class CartItemRulesValidator {
  constructor(
    private readonly prisma: PrismaService,
    private readonly priceCalculationService: PriceCalculationService,
  ) {}

  /**
   * personalizacao=false não aceita nome/número.
   * `explicit` indica que nome/número vieram na requisição atual.
   */
  normalizePersonalization(
    personalizacao: boolean,
    patchNome: string | null | undefined,
    patchNumero: string | null | undefined,
    explicit = true,
  ) {
    if (!personalizacao) {
      if (explicit && (patchNome || patchNumero)) {
        throw new BadRequestException(
          'Nome e número na camisa só podem ser informados com personalização.',
        );
      }

      return { patchNome: null, patchNumero: null };
    }

    return { patchNome: patchNome ?? null, patchNumero: patchNumero ?? null };
  }

  /**
   * Valida a escolha (sem o modo) e devolve a variante/tamanho e o preço
   * unitário. O preço é o mesmo em pronta entrega e sob encomenda.
   */
  async resolveSelection(selection: CartItemSelection) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: selection.productId,
        deletedAt: null,
      },
      select: {
        id: true,
        ativo: true,
        tipo: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    if (!product.ativo) {
      throw new ConflictException('Este produto não está disponível.');
    }

    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: selection.variantId,
        productId: product.id,
      },
    });

    if (!variant) {
      throw new NotFoundException('Oferta não encontrada para este produto.');
    }

    if (!variant.ativo) {
      throw new ConflictException('Esta oferta não está disponível.');
    }

    if (variant.preco === null) {
      throw new ConflictException('Esta oferta ainda não possui preço.');
    }

    // Só tamanhos oferecidos pela versão (ProductVariantSize) existem
    const variantSize = await this.prisma.productVariantSize.findFirst({
      where: {
        id: selection.productSizeId,
        variantId: variant.id,
      },
      include: {
        size: true,
        estoque: true,
      },
    });

    if (!variantSize) {
      throw new NotFoundException('Tamanho não encontrado para esta oferta.');
    }

    if (
      !variantSize.size.ativo ||
      !tamanhoDaGradeDoProduto(variantSize.size, product.tipo)
    ) {
      throw new ConflictException('Este tamanho não está disponível.');
    }

    // Personalização só é vendida sob encomenda: o tamanho precisa aceitar
    if (selection.personalizacao && !variantSize.aceitaEncomenda) {
      throw new BadRequestException(PERSONALIZACAO_NAO_PERMITIDA);
    }

    if (selection.patchId !== null) {
      const patch = await this.prisma.productPatch.findFirst({
        where: {
          id: selection.patchId,
          variantId: variant.id,
        },
      });

      if (!patch) {
        throw new NotFoundException('Patch não encontrado para esta oferta.');
      }

      if (!patch.ativo) {
        throw new ConflictException('Este patch não está disponível.');
      }
    }

    // Preço oficial (base + tamanho especial + patch + personalização)
    const price = await this.priceCalculationService.execute({
      productId: product.id,
      variantId: variant.id,
      productSizeId: variantSize.id,
      patchId: selection.patchId ?? undefined,
      personalizacao: selection.personalizacao,
    });

    return { variant, variantSize, price };
  }

  /**
   * Linha já gravada (pedido): valida a escolha e o modo da linha.
   * Sob encomenda exige que o tamanho (ainda) aceite encomenda;
   * personalização nunca é pronta entrega.
   */
  async resolve(selection: CartLineSelection) {
    const resolved = await this.resolveSelection(selection);

    if (
      selection.modoVenda === ProductAvailability.SOB_ENCOMENDA &&
      !resolved.variantSize.aceitaEncomenda
    ) {
      throw new ConflictException(
        `O tamanho ${resolved.variantSize.size.nome} não aceita mais encomenda. Remova-o do carrinho.`,
      );
    }

    if (
      selection.personalizacao &&
      selection.modoVenda !== ProductAvailability.SOB_ENCOMENDA
    ) {
      throw new BadRequestException(PERSONALIZACAO_NAO_PERMITIDA);
    }

    return resolved;
  }

  /**
   * Divide a quantidade pedida entre pronta entrega (unidades físicas livres,
   * descontando as linhas pronta entrega do mesmo tamanho já no carrinho) e
   * sob encomenda (o restante, se o tamanho aceitar). Sem encomenda e sem
   * estoque suficiente: 409 com o disponível.
   */
  async allocate(
    db: Db,
    params: {
      cartId: number;
      variantSize: {
        id: number;
        aceitaEncomenda: boolean;
        size: { nome: string };
        estoque: { quantidade: number; reservado: number } | null;
      };
      quantidade: number;
      personalizacao: boolean;
      ignoreItemIds: number[];
    },
  ) {
    const { cartId, variantSize, quantidade, ignoreItemIds } = params;

    const disponivel = availableStock(variantSize.estoque);

    // Linhas pronta entrega do mesmo tamanho já consomem o estoque livre
    const sameSize = await db.cartItem.findMany({
      where: {
        cartId,
        productSizeId: variantSize.id,
        modoVenda: ProductAvailability.PRONTA_ENTREGA,
      },
      select: {
        id: true,
        quantidade: true,
      },
    });

    const outrasLinhas = sameSize
      .filter((item) => !ignoreItemIds.includes(item.id))
      .reduce((sum, item) => sum + item.quantidade, 0);

    const split = splitQuantity({
      quantidade,
      livre: disponivel - outrasLinhas,
      aceitaEncomenda: variantSize.aceitaEncomenda,
      personalizacao: params.personalizacao,
    });

    if (split.faltando > 0) {
      if (disponivel === 0) {
        throw new ConflictException(
          `Sem estoque disponível para o tamanho ${variantSize.size.nome}.`,
        );
      }

      const noCarrinho = sameSize.reduce(
        (sum, item) => sum + item.quantidade,
        0,
      );

      throw new ConflictException(
        `Estoque insuficiente para o tamanho ${variantSize.size.nome}. ` +
          `Disponível: ${disponivel}` +
          (noCarrinho > 0 ? ` (já no carrinho: ${noCarrinho}).` : '.'),
      );
    }

    return {
      prontaEntrega: split.prontaEntrega,
      sobEncomenda: split.sobEncomenda,
    };
  }

  /** Quantidade máxima por linha do carrinho. */
  ensureLineMax(quantidade: number) {
    if (quantidade > MAX_CART_ITEM_QUANTITY) {
      throw new ConflictException(
        `A quantidade máxima por item é ${MAX_CART_ITEM_QUANTITY}.`,
      );
    }
  }

  /** Valor total da linha a partir do preço unitário oficial. */
  totalOf(valorUnitario: number, quantidade: number) {
    return Number((valorUnitario * quantidade).toFixed(2));
  }
}
