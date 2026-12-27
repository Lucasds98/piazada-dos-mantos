import {
  HttpStatus,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  ConsultaNaoRealizadaException,
  OrigemConsulta,
  RouteDistanceResolver,
  RoutePoint,
} from '../route-distance.resolver';
import { emPausaDaVirada } from '../services/shipping-daily-quota.service';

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
 * Este é o ÚNICO lugar que chama o Google, e só depois de reservar a consulta
 * na cota diária da loja (`reservar`, obrigatório). Reserva feita não volta.
 *
 * Os termos do Google restringem guardar resultados: não há cache aqui.
 *
 * Variáveis de ambiente:
 *   GOOGLE_ROUTES_API_KEY     (obrigatória para calcular frete)
 *   GOOGLE_ROUTES_TIMEOUT_MS  (opcional, padrão 5000, máximo 30000)
 */
export const GOOGLE_ROUTES_URL =
  'https://routes.googleapis.com/directions/v2:computeRoutes';
export const GOOGLE_ROUTES_DEFAULT_TIMEOUT_MS = 5000;
/** Bem menor que a pausa da virada do dia (5 minutos antes da meia-noite). */
export const GOOGLE_ROUTES_MAX_TIMEOUT_MS = 30_000;
/** Entre pedir a reserva e chamar o Google; acima disso a reserva é perdida. */
export const VALIDADE_RESERVA_MS = 10_000;

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Só conclui sem erro se a consulta foi reservada e gravada. */
type ReservarConsulta = (consulta: OrigemConsulta) => Promise<void>;

/** Hora do dia e tempo decorrido (este não muda com ajuste de relógio). */
export interface Relogio {
  data: () => number;
  decorrido: () => number;
}

const RELOGIO: Relogio = {
  data: () => Date.now(),
  decorrido: () => performance.now(),
};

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
  private readonly relogio: Relogio;

  constructor(
    options: { apiKey?: string; timeoutMs?: number; relogio?: Relogio },
    private readonly reservar: ReservarConsulta,
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {
    this.apiKey = options.apiKey?.trim() ?? '';
    this.timeoutMs = Math.min(
      options.timeoutMs ?? GOOGLE_ROUTES_DEFAULT_TIMEOUT_MS,
      GOOGLE_ROUTES_MAX_TIMEOUT_MS,
    );
    this.relogio = options.relogio ?? RELOGIO;
  }

  async distanceMeters(
    origem: RoutePoint,
    destino: RoutePoint,
    consulta: OrigemConsulta,
  ): Promise<number> {
    // Sem a chave não há chamada: nem gasta a cota
    if (!this.apiKey) {
      return this.naoRealizada('GOOGLE_ROUTES_API_KEY não configurada');
    }

    const data = this.relogio.data();
    const decorrido = this.relogio.decorrido();

    // Erro aqui (sem cota, pausa, banco fora do ar) sobe e nada é chamado
    await this.reservar(consulta);

    // Processo parado entre a reserva e a chamada: ela poderia cair no dia
    // seguinte do Google. Dois relógios, porque um deles pode parar junto.
    const agora = this.relogio.data();
    const demorou = [agora - data, this.relogio.decorrido() - decorrido].some(
      (ms) => ms < 0 || ms > VALIDADE_RESERVA_MS,
    );

    if (demorou || emPausaDaVirada(agora)) {
      return this.naoRealizada('reserva vencida antes da chamada');
    }

    let body: unknown;

    // Nada assíncrono entre a conferência acima e o fetch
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
        // Um redirecionamento viraria uma segunda chamada sem reserva
        redirect: 'error',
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

  private naoRealizada(motivo: string): never {
    this.logger.warn(`Google Routes não consultado: ${motivo}.`);

    throw new ConsultaNaoRealizadaException(
      ROTA_INDISPONIVEL,
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  private fail(motivo: string): never {
    this.logger.warn(`Google Routes: ${motivo}.`);

    throw new ServiceUnavailableException(ROTA_INDISPONIVEL);
  }
}
