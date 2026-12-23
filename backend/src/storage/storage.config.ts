/**
 * Configuração do Cloudflare R2 (API compatível com S3). Opcional para
 * iniciar a API: sem ela os uploads de imagem respondem 503. As cinco
 * variáveis são validadas no primeiro uso do armazenamento.
 *
 *   R2_ACCOUNT_ID         ID da conta Cloudflare (monta o endpoint S3)
 *   R2_ACCESS_KEY_ID      chave do token de API do R2 (leitura e escrita
 *                         somente no bucket)
 *   R2_SECRET_ACCESS_KEY  segredo do mesmo token
 *   R2_BUCKET_NAME        nome do bucket
 *   R2_PUBLIC_URL         URL pública https do bucket (domínio próprio ou
 *                         r2.dev), sem barra final; vira o prefixo das URLs
 *                         gravadas no banco
 *
 * Mensagens de erro citam só nomes de variáveis, nunca valores.
 */
export const R2_ENV_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_URL',
] as const;

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
  endpoint: string;
}

const text = (value?: string) => (value ?? '').trim();

// Nome de bucket do R2: 3–63 caracteres, minúsculas, dígitos e hífen
const BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
// ID da conta: só letras e dígitos (entra no host do endpoint)
const ACCOUNT = /^[A-Za-z0-9]{8,64}$/;

function publicUrlValida(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === 'https:' &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

/** Variáveis ausentes ou inválidas (nomes, nunca valores). */
export function invalidR2Config(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const problemas: string[] = [];

  for (const nome of R2_ENV_VARS) {
    if (!text(env[nome])) problemas.push(nome);
  }

  const account = text(env.R2_ACCOUNT_ID);
  const bucket = text(env.R2_BUCKET_NAME);
  const publicUrl = text(env.R2_PUBLIC_URL);

  if (account && !ACCOUNT.test(account)) problemas.push('R2_ACCOUNT_ID');
  if (bucket && !BUCKET.test(bucket)) problemas.push('R2_BUCKET_NAME');
  if (publicUrl && !publicUrlValida(publicUrl)) problemas.push('R2_PUBLIC_URL');

  return [...new Set(problemas)];
}

/** null = armazenamento não configurado (uploads respondem 503). */
export function loadR2Config(
  env: Record<string, string | undefined> = process.env,
): R2Config | null {
  if (invalidR2Config(env).length) return null;

  const accountId = text(env.R2_ACCOUNT_ID);

  return {
    accountId,
    accessKeyId: text(env.R2_ACCESS_KEY_ID),
    secretAccessKey: text(env.R2_SECRET_ACCESS_KEY),
    bucket: text(env.R2_BUCKET_NAME),
    publicUrl: text(env.R2_PUBLIC_URL).replace(/\/+$/, ''),
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  };
}
