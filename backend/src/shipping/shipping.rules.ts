/**
 * Regra comercial do frete (Curitiba e região), sem I/O: recebe a
 * configuração já lida de Setting e devolve o resultado.
 *
 *   cidade do CEP fora de cidadesCobertura   → fora da área de entrega
 *   subtotal > freteGratisAcimaDe            → grátis
 *   distância ≤ faixa1MaxKm                  → faixa1Valor
 *   faixa1MaxKm < distância ≤ faixa2MaxKm    → faixa2Valor
 *   distância > faixa2MaxKm                  → faixa3Valor
 */

export interface ShippingConfig {
  freteGratisAcimaDe: number;
  faixa1MaxKm: number;
  faixa1Valor: number;
  faixa2MaxKm: number;
  faixa2Valor: number;
  faixa3Valor: number;
  origemCep: string;
  /** Municípios atendidos (FRETE_CIDADES_COBERTURA), já normalizados. */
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

/** Cobertura por município (não por UF nem por distância). */
export function isCidadeCoberta(cidade: string, config: ShippingConfig) {
  return config.cidadesCobertura.includes(normalizeCidade(cidade));
}

/** "Acima de": o valor exato do limite NÃO tem frete grátis. */
export function isFreteGratis(subtotal: number, config: ShippingConfig) {
  return money(subtotal) > money(config.freteGratisAcimaDe);
}

/**
 * Quanto falta para ultrapassar o limite (menor valor em centavos acima
 * dele). Zero quando já é grátis.
 */
export function faltaParaFreteGratis(subtotal: number, config: ShippingConfig) {
  if (isFreteGratis(subtotal, config)) return 0;

  return money(config.freteGratisAcimaDe - subtotal + 0.01);
}

/** Faixa e valor pela distância (subtotal até o limite). */
export function freteByDistance(
  distanciaKm: number,
  config: ShippingConfig,
): { faixa: Exclude<ShippingFaixa, 'GRATIS'>; frete: number } {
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

const EARTH_RADIUS_KM = 6371;

/** Distância física em linha reta (fórmula de Haversine), em km. */
export function distanceKm(from: Coordinates, to: Coordinates): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;

  const dLat = rad(to.latitude - from.latitude);
  const dLon = rad(to.longitude - from.longitude);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.latitude)) *
      Math.cos(rad(to.latitude)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}
