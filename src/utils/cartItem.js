import {
  SLEEVE_OPTIONS,
  VARIANT_MODEL_OPTIONS,
  labelOfOption,
} from "../mappers/productVariant.mapper";
import {
  legacyProductImageUrl,
  legacyProductThumbUrl,
  resolveImageUrl,
} from "./imageUrl";

// Apresentação dos itens do carrinho (CartDrawer e página /carrinho)

export function formatMoney(value) {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Imagem do item: foto da versão (oferta) ou, na falta dela, a miniatura
 * do produto ({folder}/thumbs/{nome}.webp) com a original como reserva.
 */
export function getCartItemImage(item) {
  const variantImage = resolveImageUrl(
    [...(item.variant?.images ?? [])].sort(
      (a, b) => Number(b.principal) - Number(a.principal)
    )[0]?.url,
    null
  );

  if (variantImage) return { src: variantImage, fallback: null };

  const fileName = item.product?.images?.[0]?.fileName;

  if (!fileName) return { src: null, fallback: null };

  return {
    src: legacyProductThumbUrl(item.product, fileName),
    fallback: legacyProductImageUrl(item.product, fileName),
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
 * Unidades pronta entrega das OUTRAS linhas do carrinho no mesmo tamanho
 * (ex.: com e sem patch). Elas consomem o mesmo estoque físico — mesma
 * regra do backend (CartItemRulesValidator.allocate). Sem `items`: 0.
 */
function outrasLinhasDoTamanho(item, items) {
  if (!Array.isArray(items)) return 0;

  return items
    .filter(
      (outra) =>
        outra.id !== item.id &&
        outra.productSizeId === item.productSizeId &&
        outra.modoVenda === "PRONTA_ENTREGA"
    )
    .reduce((total, outra) => total + (Number(outra.quantidade) || 0), 0);
}

/** Estoque livre para ESTA linha, descontadas as outras do mesmo tamanho. */
function livreParaLinha(item, items) {
  return Math.max(
    0,
    item.estoqueDisponivel - outrasLinhasDoTamanho(item, items)
  );
}

/**
 * Limite de quantidade da linha. Pronta entrega de tamanho sem encomenda:
 * o estoque disponível menos o que as outras linhas do mesmo tamanho já
 * usam (passe `items`, o carrinho inteiro). Aceita encomenda: só o máximo
 * por item (o backend divide o excedente em uma linha sob encomenda).
 * O backend continua sendo a validação final.
 */
export function getCartItemLimit(item, maximo, items) {
  if (item.estoqueDisponivel == null || item.aceitaEncomenda) return maximo;

  return Math.min(maximo, livreParaLinha(item, items));
}

// Linha pronta entrega que, somada às outras do mesmo tamanho, passa do
// estoque disponível
const faltaEstoque = (item, items) =>
  item.estoqueDisponivel !== null &&
  item.estoqueDisponivel !== undefined &&
  item.quantidade + outrasLinhasDoTamanho(item, items) > item.estoqueDisponivel;

// "… deste tamanho (somando as outras linhas do carrinho)" quando há outras
const somandoOutras = (item, items) =>
  outrasLinhasDoTamanho(item, items) > 0
    ? " deste tamanho, somando as outras linhas do carrinho"
    : "";

/**
 * Aviso BLOQUEANTE quando o item mudou depois de ir para o carrinho
 * (impede seguir para a finalização até ser resolvido). Passe `items` (o
 * carrinho inteiro) para considerar as outras linhas do mesmo tamanho.
 */
export function getCartItemWarning(item, items) {
  if (item.indisponivel) {
    return "Este item não está mais disponível. Remova-o para continuar.";
  }

  // Tamanho que aceita encomenda não bloqueia: ver getCartItemNotice
  if (faltaEstoque(item, items) && !item.aceitaEncomenda) {
    return item.estoqueDisponivel > 0
      ? `Restam apenas ${item.estoqueDisponivel} em estoque${somandoOutras(item, items)}. Ajuste a quantidade.`
      : "Este tamanho esgotou. Remova o item para continuar.";
  }

  return "";
}

/**
 * Aviso INFORMATIVO: o estoque acabou (ou diminuiu) num tamanho que aceita
 * encomenda. A conversão para sob encomenda é oferecida e confirmada na
 * finalização (409 MODO_ALTERADO); nada muda sem a confirmação do cliente.
 */
export function getCartItemNotice(item, items) {
  if (
    item.indisponivel ||
    !faltaEstoque(item, items) ||
    !item.aceitaEncomenda
  ) {
    return "";
  }

  return item.estoqueDisponivel > 0
    ? `Restam ${item.estoqueDisponivel} em pronta entrega${somandoOutras(item, items)}. O restante poderá seguir sob encomenda — você confirma na finalização.`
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
