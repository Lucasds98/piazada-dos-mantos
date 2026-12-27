import { Logger, ServiceUnavailableException } from '@nestjs/common';

import { RouteDistanceResolver, RoutePoint } from '../route-distance.resolver';

/**
 * Provedor de rota: Google Routes API (Compute Routes).
 *   POST https://routes.googleapis.com/directions/v2:computeRoutes
 *
 * Rota de motocicleta (TWO_WHEELER), a mesma da entrega por Uber Moto. Sem
 * rota de moto → 503: nunca se tenta de novo com carro ou linha reta.
 *
 * CADA chamada é uma consulta faturável do Google acima da franquia mensal, e
 * TWO_WHEELER é cobrado na categoria mais cara (Compute Routes Enterprise).
 * Sem GOOGLE_ROUTES_API_KEY nenhuma chamada é feita (503). Só a distância é
 * pedida (FieldMask) e sem trânsito (TRAFFIC_UNAWARE): distância estável entre
 * a cotação e o pedido.
 *
 * Os termos do Google restringem guardar resultados: não há cache aqui.
 *
 * Variáveis de ambiente:
 *   GOOGLE_ROUTES_API_KEY     (obrigatória para calcular frete)
 *   GOOGLE_ROUTES_TIMEOUT_MS  (opcional, padrão 5000)
 */
export const GOOGLE_ROUTES_URL =
  'https://routes.googleapis.com/directions/v2:computeRoutes';
export const GOOGLE_ROUTES_DEFAULT_TIMEOUT_MS = 5000;

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export const ROTA_INDISPONIVEL =
  'O cálculo da rota de entrega está indisponível no momento. Tente novamente em instantes.';

const toWaypoint = (point: RoutePoint) =>
  'endereco' in point
    ? { address: point.endereco }
    : {
        location: {
          latLng: { latitude: point.latitude, longitude: point.longitude },
        },
      };

export class GoogleRoutesDistanceResolver implements RouteDistanceResolver {
  private readonly logger = new Logger(GoogleRoutesDistanceResolver.name);
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(
    options: { apiKey?: string; timeoutMs?: number } = {},
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.timeoutMs = options.timeoutMs ?? GOOGLE_ROUTES_DEFAULT_TIMEOUT_MS;
  }

  async distanceMeters(
    origem: RoutePoint,
    destino: RoutePoint,
  ): Promise<number> {
    if (!this.apiKey) {
      return this.fail('GOOGLE_ROUTES_API_KEY não configurada');
    }

    let body: unknown;

    try {
      const response = await this.fetchFn(GOOGLE_ROUTES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': 'routes.distanceMeters',
        },
        body: JSON.stringify({
          origin: toWaypoint(origem),
          destination: toWaypoint(destino),
          travelMode: 'TWO_WHEELER',
          routingPreference: 'TRAFFIC_UNAWARE',
          languageCode: 'pt-BR',
          regionCode: 'BR',
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) return this.fail(`HTTP ${response.status}`);

      body = await response.json();
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;

      // Só o nome do erro: nunca a chave nem o endereço do cliente
      return this.fail((error as { name?: string } | null)?.name ?? 'erro');
    }

    const meters = (body as { routes?: { distanceMeters?: unknown }[] } | null)
      ?.routes?.[0]?.distanceMeters;

    // Sem rota ou resposta inesperada: nunca vira distância 0
    if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) {
      return this.fail('resposta sem distância');
    }

    return meters;
  }

  private fail(motivo: string): never {
    this.logger.warn(`Google Routes: ${motivo}.`);

    throw new ServiceUnavailableException(ROTA_INDISPONIVEL);
  }
}
