import { ProductAvailability } from '@prisma/client';

/**
 * Modo de venda calculado por tamanho (fonte da verdade):
 *
 *   disponível > 0                     → PRONTA_ENTREGA (até o disponível)
 *   disponível = 0 e aceitaEncomenda   → SOB_ENCOMENDA (prazo da versão)
 *   disponível = 0 e !aceitaEncomenda  → ESGOTADO
 *   sem ProductVariantSize             → o tamanho não existe na versão
 *
 * ProductVariant.disponibilidade é legado e NÃO participa desta decisão.
 */
export type SizeSaleState = ProductAvailability | 'ESGOTADO';

type StockLike = { quantidade: number; reservado: number } | null | undefined;

/** Estoque físico disponível para venda (quantidade − reservado). */
export function availableStock(estoque: StockLike): number {
  return Math.max(0, (estoque?.quantidade ?? 0) - (estoque?.reservado ?? 0));
}

export function sizeSaleState(size: {
  aceitaEncomenda: boolean;
  estoque?: StockLike;
}): SizeSaleState {
  if (availableStock(size.estoque) > 0) {
    return ProductAvailability.PRONTA_ENTREGA;
  }

  return size.aceitaEncomenda ? ProductAvailability.SOB_ENCOMENDA : 'ESGOTADO';
}

/**
 * Divide uma quantidade pedida entre os modos: primeiro as unidades físicas
 * livres (pronta entrega), o restante sob encomenda se o tamanho aceitar.
 * Personalização vai inteira para sob encomenda (nunca consome estoque).
 * `faltando` > 0 quando o tamanho não aceita encomenda e falta estoque.
 */
export function splitQuantity(params: {
  quantidade: number;
  livre: number;
  aceitaEncomenda: boolean;
  personalizacao?: boolean;
}): { prontaEntrega: number; sobEncomenda: number; faltando: number } {
  const { quantidade, aceitaEncomenda } = params;

  if (params.personalizacao) {
    return aceitaEncomenda
      ? { prontaEntrega: 0, sobEncomenda: quantidade, faltando: 0 }
      : { prontaEntrega: 0, sobEncomenda: 0, faltando: quantidade };
  }

  const prontaEntrega = Math.min(quantidade, Math.max(0, params.livre));
  const resto = quantidade - prontaEntrega;

  return aceitaEncomenda
    ? { prontaEntrega, sobEncomenda: resto, faltando: 0 }
    : { prontaEntrega, sobEncomenda: 0, faltando: resto };
}

/** Prazo do item: só existe no modo sob encomenda (prazo da versão). */
export function prazoDoModo(
  modoVenda: ProductAvailability,
  prazoDias: number | null,
): number | null {
  return modoVenda === ProductAvailability.SOB_ENCOMENDA ? prazoDias : null;
}
