import { ProductVariantModel, SleeveType } from '@prisma/client';

/**
 * Snapshot do item no momento da compra: o pedido não pode depender de
 * alterações futuras no catálogo (nome, SKU, rótulo, imagem, prazo, patch).
 */

// Mesmos rótulos exibidos na loja (frontend: mappers/productVariant.mapper.js)
const MODEL_LABELS: Record<ProductVariantModel, string> = {
  TORCEDOR: 'Torcedor',
  JOGADOR: 'Jogador',
  TORCEDOR_JOGADOR: 'Torcedor/Jogador',
  RETRO: 'Retrô',
};

const SLEEVE_LABELS: Record<SleeveType, string> = {
  SHORT: 'Manga curta',
  LONG: 'Manga comprida',
  SLEEVELESS: 'Sem manga (regata)',
};

export type SkuOrigem = 'TAMANHO' | 'OFERTA' | 'PRODUTO' | 'SNAPSHOT';

/**
 * SKU do item, nesta ordem:
 *   1. ProductVariantSize.sku  2. ProductVariant.sku  3. Product.sku
 *   4. SNAP-P{productId}-V{variantId}-S{productSizeId} (gerado; o catálogo
 *      não é alterado). O prefixo SNAP- identifica que não veio do catálogo.
 */
export function resolveOrderItemSku(params: {
  productId: number;
  variantId: number;
  productSizeId: number;
  sizeSku?: string | null;
  variantSku?: string | null;
  productSku?: string | null;
}): { sku: string; origem: SkuOrigem } {
  const candidates: [string | null | undefined, SkuOrigem][] = [
    [params.sizeSku, 'TAMANHO'],
    [params.variantSku, 'OFERTA'],
    [params.productSku, 'PRODUTO'],
  ];

  for (const [value, origem] of candidates) {
    const sku = value?.trim();

    if (sku) return { sku, origem };
  }

  return {
    sku: `SNAP-P${params.productId}-V${params.variantId}-S${params.productSizeId}`,
    origem: 'SNAPSHOT',
  };
}

/** Rótulo da versão, igual ao da loja ("Torcedor · Manga curta", "Retrô"). */
export function variantLabel(variant: {
  modelo: ProductVariantModel;
  manga?: SleeveType | null;
  nome?: string | null;
}): string {
  if (variant.modelo === ProductVariantModel.RETRO) {
    return MODEL_LABELS.RETRO;
  }

  const label = [
    MODEL_LABELS[variant.modelo],
    variant.manga ? SLEEVE_LABELS[variant.manga] : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return label || variant.nome || '';
}

/**
 * Imagem do item: foto principal da oferta ou, na falta dela, a primeira
 * imagem do produto (caminho público /images/{país}/{liga}/{time}/{pasta}).
 */
export function orderItemImage(params: {
  variantImages: { url: string; principal: boolean; ordem: number }[];
  product: {
    folder: string;
    images: { fileName: string }[];
    team: {
      slug: string;
      league: { slug: string; country: { slug: string } | null } | null;
    } | null;
  } | null;
}): string | null {
  const variantImage = [...params.variantImages].sort(
    (a, b) => Number(b.principal) - Number(a.principal) || a.ordem - b.ordem,
  )[0];

  if (variantImage) return variantImage.url;

  const { product } = params;
  const fileName = product?.images[0]?.fileName;
  const league = product?.team?.league;

  if (!product || !fileName || !league?.country) return null;

  return (
    `/images/${league.country.slug}/${league.slug}` +
    `/${product.team!.slug}/${product.folder}/${fileName}`
  );
}
