import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

import { isProductionEnv } from './runtime-env';

/** Origens do frontend (lista separada por vírgula, origens completas). */
export const CORS_ORIGINS_ENV = 'BACKEND_CORS_ORIGINS';

/** Usadas só em desenvolvimento, quando BACKEND_CORS_ORIGINS não existe. */
export const DEV_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
] as const;

export const CORS_METHODS = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS',
];

export const CORS_ALLOWED_HEADERS = ['Content-Type', 'Authorization'];

/**
 * Lê e valida BACKEND_CORS_ORIGINS. Cada item precisa ser uma origem
 * completa (protocolo + host [+ porta]), sem caminho nem curinga; a
 * comparação depois é exata. Em produção a lista é obrigatória e só aceita
 * https. Erros citam o item recusado (origens não são segredos).
 */
export function resolveCorsOrigins(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const producao = isProductionEnv(env);
  const bruto = (env[CORS_ORIGINS_ENV] ?? '').trim();

  if (!bruto) {
    if (producao) {
      throw new Error(
        `${CORS_ORIGINS_ENV} é obrigatória em produção: informe as origens do frontend separadas por vírgula (ex.: https://loja.exemplo.com.br).`,
      );
    }

    return [...DEV_CORS_ORIGINS];
  }

  const itens = bruto
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (!itens.length) {
    throw new Error(`${CORS_ORIGINS_ENV} não contém nenhuma origem válida.`);
  }

  const origens = itens.map((item) => {
    if (item.includes('*')) {
      throw new Error(
        `${CORS_ORIGINS_ENV}: curingas não são aceitos ("${item}"). Liste cada origem completa.`,
      );
    }

    let url: URL;

    try {
      url = new URL(item);
    } catch {
      throw new Error(`${CORS_ORIGINS_ENV}: origem inválida ("${item}").`);
    }

    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new Error(`${CORS_ORIGINS_ENV}: origem inválida ("${item}").`);
    }

    // Origem = protocolo://host[:porta], sem caminho, query, hash ou usuário
    if (url.origin !== item.replace(/\/$/, '').toLowerCase()) {
      throw new Error(
        `${CORS_ORIGINS_ENV}: informe só a origem, sem caminho ("${item}" → "${url.origin}").`,
      );
    }

    if (producao && url.protocol !== 'https:') {
      throw new Error(
        `${CORS_ORIGINS_ENV}: em produção só origens https são aceitas ("${item}").`,
      );
    }

    return url.origin;
  });

  return [...new Set(origens)];
}

/**
 * Opções de CORS com lista fixa de origens (comparação exata). Requisições
 * sem cabeçalho Origin (servidor a servidor: webhook da InfinitePay, health
 * check, curl) não são afetadas pelo CORS e seguem normalmente; origens fora
 * da lista recebem a resposta sem os cabeçalhos de CORS (o navegador bloqueia).
 */
export function buildCorsOptions(
  env: Record<string, string | undefined> = process.env,
): CorsOptions {
  const permitidas = new Set(resolveCorsOrigins(env));

  return {
    origin: (origin, callback) => {
      callback(null, !origin || permitidas.has(origin));
    },
    credentials: true,
    methods: CORS_METHODS,
    allowedHeaders: CORS_ALLOWED_HEADERS,
  };
}
