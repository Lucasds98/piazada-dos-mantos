import { Prisma, ProductAvailability } from '@prisma/client';

import { ProductMapper } from '../product/mapper/product.mapper';
import { tamanhoDaGradeDoProduto } from '../size/size-grade';
import { availableStock, prazoDoModo } from '../product-variant-size/sale-mode';

/** Relações necessárias para o frontend renderizar cada item do carrinho. */
export const CART_ITEM_INCLUDE = {
  Product: {
    include: {
      category: true,
      season: true,
      team: {
        include: {
          league: {
            include: {
              country: true,
            },
          },
        },
      },
      images: {
        orderBy: {
          ordem: 'asc',
        },
      },
    },
  },
  variant: {
    include: {
      images: {
        orderBy: {
          ordem: 'asc',
        },
      },
    },
  },
  productSize: {
    include: {
      size: true,
      estoque: true,
    },
  },
  patch: true,
} satisfies Prisma.CartItemInclude;

export const CART_INCLUDE = {
  itens: {
    include: CART_ITEM_INCLUDE,
    orderBy: {
      id: 'asc',
    },
  },
} satisfies Prisma.CartInclude;

export type CartItemWithRelations = Prisma.CartItemGetPayload<{
  include: typeof CART_ITEM_INCLUDE;
}>;

export type CartWithItems = Prisma.CartGetPayload<{
  include: typeof CART_INCLUDE;
}>;

const toNumber = (value: Prisma.Decimal | number | null) =>
  value === null ? null : Number(value);

export class CartMapper {
  static toItemResponse(item: CartItemWithRelations) {
    const { Product: product, variant, productSize, patch } = item;

    // Modo da linha (calculado ao adicionar): só pronta entrega usa estoque
    const prontaEntrega = item.modoVenda === ProductAvailability.PRONTA_ENTREGA;

    const estoqueDisponivel = prontaEntrega
      ? availableStock(productSize.estoque)
      : null;

    // Item que deixou de estar à venda depois de adicionado
    const indisponivel =
      !product ||
      product.deletedAt !== null ||
      !product.ativo ||
      !variant.ativo ||
      !productSize.size.ativo ||
      !tamanhoDaGradeDoProduto(productSize.size, product.tipo) ||
      (patch !== null && !patch.ativo);

    return {
      id: item.id,
      productId: item.productId,
      product: product ? ProductMapper.toResponse(product) : null,
      variantId: item.variantId,
      variant: {
        id: variant.id,
        nome: variant.nome,
        sku: variant.sku,
        modelo: variant.modelo,
        manga: variant.manga,
        prazoDias: variant.prazoDias,
        preco: toNumber(variant.preco),
        images: variant.images.map((image) => ({
          id: image.id,
          url: image.url,
          ordem: image.ordem,
          principal: image.principal,
        })),
      },
      productSizeId: item.productSizeId,
      tamanho: {
        id: productSize.size.id,
        nome: productSize.size.nome,
        ordem: productSize.size.ordem,
        sku: productSize.sku,
      },
      modoVenda: item.modoVenda,
      // Prazo da encomenda (só nas linhas sob encomenda)
      prazoDias: prazoDoModo(item.modoVenda, variant.prazoDias),
      aceitaEncomenda: productSize.aceitaEncomenda,
      estoqueDisponivel,
      indisponivel,
      quantidade: item.quantidade,
      valorUnitario: toNumber(item.valorUnitario),
      valorTotal: toNumber(item.valorTotal),
      patchId: item.patchId,
      patch: patch
        ? { id: patch.id, nome: patch.nome, preco: toNumber(patch.preco) }
        : null,
      personalizacao: item.personalizacao,
      patchNome: item.patchNome,
      patchNumero: item.patchNumero,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  static toResponse(cart: CartWithItems | null) {
    const items = (cart?.itens ?? []).map((item) =>
      CartMapper.toItemResponse(item),
    );

    const subtotal = items.reduce(
      (sum, item) => sum + (item.valorTotal ?? 0),
      0,
    );

    return {
      id: cart?.id ?? null,
      items,
      quantidadeTotal: items.reduce((sum, item) => sum + item.quantidade, 0),
      subtotal: Number(subtotal.toFixed(2)),
    };
  }
}
