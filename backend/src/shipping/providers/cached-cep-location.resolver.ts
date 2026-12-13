import { CepLocation, CepLocationResolver } from '../cep-location.resolver';

/**
 * Cache em memória (por processo) na frente de outro resolvedor.
 *   - guarda somente sucessos, por `ttlMs`;
 *   - no máximo `maxEntries` CEPs (remove o mais antigo ao encher);
 *   - consultas simultâneas do mesmo CEP compartilham a mesma requisição.
 *
 * Variáveis de ambiente (opcionais):
 *   CEP_CACHE_TTL_MS      (padrão 24h)
 *   CEP_CACHE_MAX_ENTRIES (padrão 1000)
 */
export const CEP_CACHE_DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
export const CEP_CACHE_DEFAULT_MAX_ENTRIES = 1000;

export class CachedCepLocationResolver implements CepLocationResolver {
  private readonly cache = new Map<
    string,
    { value: CepLocation; expiresAt: number }
  >();
  private readonly inFlight = new Map<string, Promise<CepLocation>>();

  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(
    private readonly inner: CepLocationResolver,
    options: { ttlMs?: number; maxEntries?: number } = {},
    private readonly now: () => number = () => Date.now(),
  ) {
    this.ttlMs = options.ttlMs ?? CEP_CACHE_DEFAULT_TTL_MS;
    this.maxEntries = Math.max(
      1,
      options.maxEntries ?? CEP_CACHE_DEFAULT_MAX_ENTRIES,
    );
  }

  async locate(cep: string): Promise<CepLocation> {
    const cached = this.cache.get(cep);

    if (cached && cached.expiresAt > this.now()) {
      return { ...cached.value };
    }

    this.cache.delete(cep);

    const pending = this.inFlight.get(cep);

    if (pending) return { ...(await pending) };

    const request = this.inner.locate(cep);

    this.inFlight.set(cep, request);

    try {
      const value = await request;

      this.store(cep, value);

      return { ...value };
    } finally {
      this.inFlight.delete(cep);
    }
  }

  private store(cep: string, value: CepLocation) {
    // Map mantém a ordem de inserção: o primeiro é o mais antigo
    for (const oldest of this.cache.keys()) {
      if (this.cache.size < this.maxEntries) break;

      this.cache.delete(oldest);
    }

    this.cache.set(cep, { value, expiresAt: this.now() + this.ttlMs });
  }
}
