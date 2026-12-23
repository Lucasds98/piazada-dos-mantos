/*
 * Modo de venda por tamanho — mesma regra do backend
 * (backend/src/product-variant-size/sale-mode.ts):
 *
 *   disponível > 0                     → PRONTA_ENTREGA
 *   disponível = 0 e aceitaEncomenda   → SOB_ENCOMENDA (prazo da versão)
 *   disponível = 0 e !aceitaEncomenda  → ESGOTADO
 *
 * O servidor é quem decide o modo de cada linha do carrinho; aqui é só para
 * exibir o que vai acontecer. ProductVariant.disponibilidade é legado.
 */

export const PRONTA_ENTREGA = "PRONTA_ENTREGA";
export const SOB_ENCOMENDA = "SOB_ENCOMENDA";
export const ESGOTADO = "ESGOTADO";

/** Estoque físico disponível (quantidade − reservado). */
export function availableStock(variantSize) {
  const quantidade = variantSize?.estoque?.quantidade ?? 0;
  const reservado = variantSize?.estoque?.reservado ?? 0;

  return Math.max(0, quantidade - reservado);
}

export function getSizeSaleState(variantSize) {
  if (availableStock(variantSize) > 0) return PRONTA_ENTREGA;

  return variantSize?.aceitaEncomenda ? SOB_ENCOMENDA : ESGOTADO;
}

/**
 * Unidades do tamanho que o carrinho já ocupa do estoque físico: soma das
 * linhas PRONTA_ENTREGA do mesmo ProductVariantSize. Linhas SOB_ENCOMENDA
 * não consomem estoque. Mesma regra do backend (allocate em
 * cart/validators/cart-item-rules.validator); o servidor continua decidindo.
 */
export function quantityInCart(items, productSizeId) {
  if (!Array.isArray(items) || productSizeId == null) return 0;

  return items
    .filter(
      (item) =>
        Number(item.productSizeId) === Number(productSizeId) &&
        item.modoVenda === PRONTA_ENTREGA
    )
    .reduce((total, item) => total + (Number(item.quantidade) || 0), 0);
}

/** Estoque físico ainda livre depois do que já está no carrinho. */
export function availableForCart(variantSize, noCarrinho = 0) {
  return Math.max(0, availableStock(variantSize) - noCarrinho);
}

/**
 * Como uma quantidade seria dividida: primeiro o estoque físico ainda livre
 * (descontando o que já está no carrinho como pronta entrega), o resto
 * sob encomenda (se o tamanho aceitar). Personalização é sempre encomenda.
 */
export function splitQuantity(
  variantSize,
  quantidade,
  personalizacao,
  noCarrinho = 0
) {
  const aceita = !!variantSize?.aceitaEncomenda;

  if (personalizacao) {
    return aceita
      ? { prontaEntrega: 0, sobEncomenda: quantidade }
      : { prontaEntrega: 0, sobEncomenda: 0 };
  }

  const prontaEntrega = Math.min(
    quantidade,
    availableForCart(variantSize, noCarrinho)
  );

  return {
    prontaEntrega,
    sobEncomenda: aceita ? quantidade - prontaEntrega : 0,
  };
}

export function prazoLabel(prazoDias) {
  return prazoDias > 0 ? `prazo de ${prazoDias} dias` : "";
}

/** Rótulo do modo de uma linha de venda (carrinho/pedido). */
export function saleModeLabel(modoVenda, prazoDias) {
  if (modoVenda === SOB_ENCOMENDA) {
    const prazo = prazoLabel(prazoDias);

    return prazo ? `Sob encomenda · ${prazo}` : "Sob encomenda";
  }

  return "Pronta entrega";
}

/**
 * Tamanho pré-selecionado ao abrir a versão: o primeiro (na ordem dos
 * tamanhos) com estoque disponível; sem estoque, o primeiro vendido sob
 * encomenda; nenhum se nada puder ser comprado.
 */
export function getDefaultSize(sizes) {
  return (
    sizes.find((size) => getSizeSaleState(size) === PRONTA_ENTREGA) ??
    sizes.find((size) => getSizeSaleState(size) === SOB_ENCOMENDA) ??
    null
  );
}
