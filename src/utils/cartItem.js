import {
  SLEEVE_OPTIONS,
  VARIANT_MODEL_OPTIONS,
  labelOfOption,
} from "../mappers/productVariant.mapper";

// Apresentação dos itens do carrinho (CartDrawer e página /carrinho)

export function formatMoney(value) {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function buildProductImageUrl(product, fileName) {
  const league = product?.team?.league;

  if (!league?.country?.slug) return null;

  return `/images/${league.country.slug}/${league.slug}/${product.team.slug}/${product.folder}/${fileName}`;
}

/**
 * Imagem do item: foto da versão (oferta) ou, na falta dela, a miniatura
 * do produto ({folder}/thumbs/{nome}.webp) com a original como reserva.
 */
export function getCartItemImage(item) {
  const variantImage =
    [...(item.variant?.images ?? [])].sort(
      (a, b) => Number(b.principal) - Number(a.principal)
    )[0]?.url ?? null;

  if (variantImage) return { src: variantImage, fallback: null };

  const fileName = item.product?.images?.[0]?.fileName;

  if (!fileName) return { src: null, fallback: null };

  const thumbName = fileName.replace(/\.[^.]+$/, "");

  return {
    src: buildProductImageUrl(item.product, `thumbs/${thumbName}.webp`),
    fallback: buildProductImageUrl(item.product, fileName),
  };
}

/** Rótulo da versão, como na página de produto ("Torcedor · Manga curta"). */
export function getVariantLabel(variant) {
  if (!variant) return "";

  if (variant.modelo === "RETRO") return "Retrô";

  const label = [
    labelOfOption(VARIANT_MODEL_OPTIONS, variant.modelo),
    variant.manga ? labelOfOption(SLEEVE_OPTIONS, variant.manga) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return label || variant.nome || "";
}

/** Texto da personalização: "LUCAS · 10" (ou vazio se não houver). */
export function getPersonalizationLabel(item) {
  if (!item.personalizacao) return "";

  const parts = [item.patchNome, item.patchNumero].filter(Boolean);

  return parts.length ? parts.join(" · ") : "sem nome/número informado";
}

/**
 * Limite de quantidade da linha. Pronta entrega de tamanho sem encomenda:
 * o estoque disponível. Aceita encomenda: só o máximo por item (o backend
 * divide o excedente em uma linha sob encomenda).
 */
export function getCartItemLimit(item, maximo) {
  if (item.estoqueDisponivel == null || item.aceitaEncomenda) return maximo;

  return Math.min(maximo, item.estoqueDisponivel);
}

// Linha pronta entrega com quantidade acima do estoque disponível
const faltaEstoque = (item) =>
  item.estoqueDisponivel !== null &&
  item.estoqueDisponivel !== undefined &&
  item.quantidade > item.estoqueDisponivel;

/**
 * Aviso BLOQUEANTE quando o item mudou depois de ir para o carrinho
 * (impede seguir para a finalização até ser resolvido).
 */
export function getCartItemWarning(item) {
  if (item.indisponivel) {
    return "Este item não está mais disponível. Remova-o para continuar.";
  }

  // Tamanho que aceita encomenda não bloqueia: ver getCartItemNotice
  if (faltaEstoque(item) && !item.aceitaEncomenda) {
    return item.estoqueDisponivel > 0
      ? `Restam apenas ${item.estoqueDisponivel} em estoque. Ajuste a quantidade.`
      : "Este tamanho esgotou. Remova o item para continuar.";
  }

  return "";
}

/**
 * Aviso INFORMATIVO: o estoque acabou (ou diminuiu) num tamanho que aceita
 * encomenda. A conversão para sob encomenda é oferecida e confirmada na
 * finalização (409 MODO_ALTERADO); nada muda sem a confirmação do cliente.
 */
export function getCartItemNotice(item) {
  if (item.indisponivel || !faltaEstoque(item) || !item.aceitaEncomenda) {
    return "";
  }

  return item.estoqueDisponivel > 0
    ? `Restam ${item.estoqueDisponivel} em pronta entrega. O restante poderá seguir sob encomenda — você confirma na finalização.`
    : "O estoque deste tamanho acabou. Ele poderá seguir sob encomenda — você confirma na finalização.";
}

// Troca a miniatura pela imagem original se ela não existir
export function handleCartImageError(event, fallback) {
  const img = event.currentTarget;

  if (fallback && img.dataset.fallback !== "1") {
    img.dataset.fallback = "1";
    img.src = fallback;
  }
}
