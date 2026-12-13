import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { CepLocation, CepLocationResolver } from '../cep-location.resolver';

/**
 * Provedor CEP → localização: AwesomeAPI CEP (gratuito, sem chave).
 *   GET https://cep.awesomeapi.com.br/json/{cep}
 *   200 → { city, state, lat, lng, ... }   404 → { code: "not_found" }
 *
 * Serviço público: sem SLA nem limite garantido. Qualquer falha vira erro
 * controlado (400 para CEP inexistente; 503 para indisponibilidade,
 * timeout ou resposta inválida). Nunca devolve coordenadas inventadas.
 *
 * Variáveis de ambiente (opcionais):
 *   CEP_PROVIDER_URL         (padrão https://cep.awesomeapi.com.br/json)
 *   CEP_PROVIDER_TIMEOUT_MS  (padrão 5000)
 */
export const AWESOME_API_DEFAULT_URL = 'https://cep.awesomeapi.com.br/json';
export const CEP_PROVIDER_DEFAULT_TIMEOUT_MS = 5000;

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

const UNAVAILABLE =
  'O serviço de localização de CEP está indisponível no momento. Tente novamente em instantes.';

export class AwesomeApiCepLocationResolver implements CepLocationResolver {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(
    options: { baseUrl?: string; timeoutMs?: number } = {},
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {
    this.baseUrl = (options.baseUrl ?? AWESOME_API_DEFAULT_URL).replace(
      /\/+$/,
      '',
    );
    this.timeoutMs = options.timeoutMs ?? CEP_PROVIDER_DEFAULT_TIMEOUT_MS;
  }

  async locate(cep: string): Promise<CepLocation> {
    let response: Response;

    try {
      response = await this.fetchFn(`${this.baseUrl}/${cep}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      // DOMException do AbortSignal.timeout nem sempre é instanceof Error
      const name = (error as { name?: unknown } | null)?.name;
      const timeout = name === 'TimeoutError' || name === 'AbortError';

      throw new ServiceUnavailableException(
        timeout
          ? 'O serviço de localização de CEP não respondeu a tempo. Tente novamente.'
          : UNAVAILABLE,
      );
    }

    if (response.status === 404 || response.status === 400) {
      throw new BadRequestException('CEP não encontrado.');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(UNAVAILABLE);
    }

    let body: unknown;

    try {
      body = await response.json();
    } catch {
      throw new ServiceUnavailableException(
        'O serviço de localização de CEP devolveu uma resposta inválida.',
      );
    }

    return this.parse(body);
  }

  /** Valida a resposta; qualquer campo ausente/inválido → 503. */
  private parse(body: unknown): CepLocation {
    const data = (body ?? {}) as Record<string, unknown>;

    if (data.code === 'not_found') {
      throw new BadRequestException('CEP não encontrado.');
    }

    const latitude = Number(data.lat);
    const longitude = Number(data.lng);
    const cidade = typeof data.city === 'string' ? data.city.trim() : '';
    const uf = typeof data.state === 'string' ? data.state.trim() : '';

    const valid =
      data.lat !== '' &&
      data.lng !== '' &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180 &&
      cidade !== '' &&
      uf !== '';

    if (!valid) {
      throw new ServiceUnavailableException(
        'O serviço de localização de CEP devolveu uma resposta inválida.',
      );
    }

    return { latitude, longitude, cidade, uf };
  }
}
