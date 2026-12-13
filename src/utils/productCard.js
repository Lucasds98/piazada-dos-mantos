function buildProductImageUrl(product, fileName) {
  const league = product.team?.league;

  if (!league?.country?.slug) return null;

  return `/images/${league.country.slug}/${league.slug}/${product.team.slug}/${product.folder}/${fileName}`;
}

// Miniatura gerada em {folder}/thumbs/{nome}.webp
function buildThumbnailUrl(product, fileName) {
  const name = fileName.replace(/\.[^.]+$/, "");

  return buildProductImageUrl(product, `thumbs/${name}.webp`);
}

// Registro ativo e não excluído (time, liga, país, categoria, marca...)
export function isAvailable(item) {
  return !!item && item.ativo !== false && !item.deletedAt;
}

// Produto da API visível na loja pública
export function isPublicProduct(product) {
  return !!product && product.ativo !== false && !product.deletedAt;
}

// Preço exibido no card: o mesmo preço base da página do produto
// (ProductVariant.preco, antes de tamanho especial, patch e personalização),
// considerando as versões ativas com preço. Versões com preços diferentes
// mostram o menor, como "A partir de".
function getCardPrice(variants = []) {
  const prices = variants
    .map((variant) => variant.preco)
    .filter((preco) => preco != null && preco !== "")
    .map(Number)
    .filter((preco) => Number.isFinite(preco));

  if (!prices.length) return { preco: null, precoAPartirDe: false };

  const menor = Math.min(...prices);

  return { preco: menor, precoAPartirDe: Math.max(...prices) > menor };
}

// Adapta o produto da API (GET /products) para o formato esperado pelo
// ProductCard. Capa: imagem principal da primeira versão; sem ela, as imagens
// antigas do produto (ProductImage, legado)
export default function toProductCard(product) {
  const variantImage = product.variants?.[0]?.images?.[0]?.url;
  const firstImage = product.images?.[0];

  return {
    id: product.id,
    nome: product.nome,
    novo: product.lancamento ?? false,
    imagens: variantImage
      ? [variantImage]
      : (product.images ?? [])
          .map((image) => buildProductImageUrl(product, image.fileName))
          .filter(Boolean),
    thumbnail:
      !variantImage && firstImage
        ? buildThumbnailUrl(product, firstImage.fileName)
        : null,
    ...getCardPrice(product.variants),
    category: product.category
      ? {
          id: product.category.id,
          nome: product.category.nome,
          slug: product.category.slug,
        }
      : null,
  };
}
