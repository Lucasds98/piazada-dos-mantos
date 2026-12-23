// Resolução central das URLs de imagem de produto.
//
// - URLs absolutas (Cloudflare R2, gravadas pela API) são usadas como vieram.
// - Caminhos antigos (/images/...) continuam relativos ao site.
// - Sem imagem (ou valor inválido): devolve o placeholder da loja, ou o
//   fallback informado (null quando a tela tem a própria reserva).

// Imagem exibida quando o produto não tem foto: o logo da loja, o mesmo do
// Header e do Footer (sempre publicado e já em cache no navegador). O
// antigo "/images/no-image.png" nunca existiu em public/.
export const PLACEHOLDER_IMAGE = "/images/logo.png";

export function resolveImageUrl(src, fallback = PLACEHOLDER_IMAGE) {
  if (typeof src !== "string") return fallback;

  const value = src.trim();

  if (!value) return fallback;

  // Absoluta (http/https) ou pré-visualização local do navegador
  if (/^https?:\/\//i.test(value) || /^blob:/i.test(value)) return value;

  // Outros esquemas (javascript:, data:, //host...) não são imagens da loja
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//")) {
    return fallback;
  }

  // Caminho antigo: sempre a partir da raiz do site
  return value.startsWith("/") ? value : `/${value}`;
}

// Imagens antigas do produto (ProductImage, legado): só o nome do arquivo é
// salvo; o caminho vem do time/liga/país e da pasta do produto.
export function legacyProductImageUrl(product, fileName) {
  const league = product?.team?.league;

  if (!fileName || !league?.country?.slug) return null;

  return `/images/${league.country.slug}/${league.slug}/${product.team.slug}/${product.folder}/${fileName}`;
}

// Miniatura antiga gerada em {folder}/thumbs/{nome}.webp
export function legacyProductThumbUrl(product, fileName) {
  if (!fileName) return null;

  const name = fileName.replace(/\.[^.]+$/, "");

  return legacyProductImageUrl(product, `thumbs/${name}.webp`);
}
