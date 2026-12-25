// Regra do backend (PriceCalculationService): tamanho com ordem acima deste
// valor recebe o adicional da configuração "Tamanho especial"
// (TAMANHO_ESPECIAL_PRECO). Apenas espelhada aqui para exibição.
export const ORDEM_MAXIMA_NORMAL = 5;

export function isSpecialSize(size) {
  return Number(size?.ordem) > ORDEM_MAXIMA_NORMAL;
}
