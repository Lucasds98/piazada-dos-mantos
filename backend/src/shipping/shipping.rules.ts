/**
 * Regra comercial do frete (Curitiba e região), sem I/O: recebe a
 * configuração já lida de Setting e devolve o resultado.
 *
 *   cidade/UF fora da cobertura              → OUTRA_CIDADE (sem valor)
 *   rota > faixa3MaxKm (no máximo 25 km)     → A_COMBINAR (sem valor)
 *   frete grátis ligado e subtotal acima dele → grátis (só até o limite)
 *   rota ≤ faixa1MaxKm                       → faixa1Valor
 *   faixa1MaxKm < rota ≤ faixa2MaxKm         → faixa2Valor
 *   faixa2MaxKm < rota ≤ faixa3MaxKm         → faixa3Valor
 *
 * A distância é sempre a da rota de carro (RouteDistanceResolver).
 */

/** Teto da entrega com valor calculado: acima disto é sempre a combinar. */
export const LIMITE_ENTREGA_KM = 25;

/** Todos os municípios da cobertura são do Paraná (ver rmc.ts). */
export const UF_COBERTURA = 'PR';

export interface ShippingConfig {
  /** Desligado = nunca há frete grátis. */
  freteGratisAtivo: boolean;
  /** Obrigatório somente com freteGratisAtivo. */
  freteGratisAcimaDe: number | null;
  faixa1MaxKm: number;
  faixa1Valor: number;
  faixa2MaxKm: number;
  faixa2Valor: number;
  faixa3MaxKm: number;
  faixa3Valor: number;
  origemCep: string;
  origemEndereco: string;
  /** Municípios atendidos, já normalizados. */
  cidadesCobertura: string[];
}

export type ShippingFaixa = 'GRATIS' | 'FAIXA_1' | 'FAIXA_2' | 'FAIXA_3';

const money = (value: number) => Number(value.toFixed(2));

/**
 * Nome de cidade comparável: sem acentos, minúsculo, espaços simples.
 * "São José dos Pinhais" → "sao jose dos pinhais"
 */
export function normalizeCidade(cidade: string): string {
  return cidade
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cobertura por município E estado (há municípios homônimos no país). */
export function isLocalCoberto(
  local: { cidade: string; uf: string },
  config: ShippingConfig,
) {
  return (
    local.uf.trim().toUpperCase() === UF_COBERTURA &&
    config.cidadesCobertura.includes(normalizeCidade(local.cidade))
  );
}

/** "Acima de": o valor exato do limite NÃO tem frete grátis. */
export function isFreteGratis(subtotal: number, config: ShippingConfig) {
  return (
    config.freteGratisAtivo &&
    config.freteGratisAcimaDe !== null &&
    money(subtotal) > money(config.freteGratisAcimaDe)
  );
}

/**
 * Quanto falta para ultrapassar o limite (menor valor em centavos acima
 * dele). Zero quando já é grátis ou quando o frete grátis está desligado.
 */
export function faltaParaFreteGratis(subtotal: number, config: ShippingConfig) {
  if (!config.freteGratisAtivo || config.freteGratisAcimaDe === null) return 0;
  if (isFreteGratis(subtotal, config)) return 0;

  return money(config.freteGratisAcimaDe - subtotal + 0.01);
}

/**
 * Faixa e valor pela distância da rota (limites superiores inclusivos).
 * Acima da última faixa → null: frete a combinar, sem valor.
 */
export function freteByDistance(
  distanciaKm: number,
  config: ShippingConfig,
): { faixa: Exclude<ShippingFaixa, 'GRATIS'>; frete: number } | null {
  if (distanciaKm > Math.min(config.faixa3MaxKm, LIMITE_ENTREGA_KM)) {
    return null;
  }

  if (distanciaKm <= config.faixa1MaxKm) {
    return { faixa: 'FAIXA_1', frete: money(config.faixa1Valor) };
  }

  if (distanciaKm <= config.faixa2MaxKm) {
    return { faixa: 'FAIXA_2', frete: money(config.faixa2Valor) };
  }

  return { faixa: 'FAIXA_3', frete: money(config.faixa3Valor) };
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}
