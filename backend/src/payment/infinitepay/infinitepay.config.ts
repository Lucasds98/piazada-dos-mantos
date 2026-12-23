/**
 * Configuração do Checkout Integrado da InfinitePay (somente backend).
 *
 * Variáveis de ambiente:
 *   INFINITEPAY_HANDLE       InfiniteTag da loja, sem o "$" (obrigatória:
 *                            o payment_check sempre exige o handle)
 *   INFINITEPAY_WEBHOOK_URL  URL pública HTTPS de
 *                            POST /api/payments/infinitepay/webhook (obrigatória)
 *   FRONTEND_URL             base do redirect_url (/pedido-confirmado/:id)
 *   INFINITEPAY_API_KEY      X-Api-Key; com ela o /links não recebe o handle
 *                            (documentação). Exigida para GERAR links: só com
 *                            ela a InfinitePay aceita options (valid_until,
 *                            formas de pagamento, single_payment). Sem ela o
 *                            payment_check (webhook/retorno) segue funcionando,
 *                            mas nenhum link novo é emitido (503).
 *   INFINITEPAY_SINGLE_PAYMENT  opcional; "true" envia single_payment (link
 *                            aceita um único pagamento). Desligado por padrão
 *                            até a validação real do comportamento.
 *   INFINITEPAY_API_URL      opcional (padrão https://api.checkout.infinitepay.io)
 *   INFINITEPAY_TIMEOUT_MS   opcional (padrão 8000)
 *
 * Faltando alguma obrigatória, o pagamento online fica indisponível (503)
 * e o restante da aplicação continua funcionando. Nenhum valor é logado.
 */
export const INFINITEPAY_DEFAULT_API_URL =
  'https://api.checkout.infinitepay.io';
export const INFINITEPAY_DEFAULT_TIMEOUT_MS = 8000;

/**
 * Valor de `payment.gateway` dos pagamentos da InfinitePay. Fica aqui (sem
 * dependências) para os services não se importarem em ciclo:
 * confirm-payment → create-checkout → expire-orders → confirm-payment.
 */
export const INFINITEPAY_GATEWAY = 'INFINITEPAY';

export interface InfinitePayConfig {
  apiUrl: string;
  handle: string;
  apiKey: string | null;
  singlePayment: boolean;
  webhookUrl: string;
  frontendUrl: string;
  timeoutMs: number;
}

export const INFINITEPAY_CONFIG = Symbol('INFINITEPAY_CONFIG');

const text = (value?: string) => (value ?? '').trim();

const httpUrl = (value: string) => {
  try {
    const url = new URL(value);

    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

/** Nomes das variáveis ausentes ou inválidas (nunca os valores). */
export function missingInfinitePayConfig(
  env: Record<string, string | undefined> = process.env,
) {
  const missing: string[] = [];

  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(text(env.INFINITEPAY_HANDLE))) {
    missing.push('INFINITEPAY_HANDLE');
  }
  if (!httpUrl(text(env.INFINITEPAY_WEBHOOK_URL))) {
    missing.push('INFINITEPAY_WEBHOOK_URL');
  }
  if (!httpUrl(text(env.FRONTEND_URL))) missing.push('FRONTEND_URL');

  const apiUrl = text(env.INFINITEPAY_API_URL);
  if (apiUrl && !httpUrl(apiUrl)) missing.push('INFINITEPAY_API_URL');

  return missing;
}

/** null = pagamento online desativado (configuração incompleta). */
export function loadInfinitePayConfig(
  env: Record<string, string | undefined> = process.env,
): InfinitePayConfig | null {
  if (missingInfinitePayConfig(env).length > 0) return null;

  const timeout = Number(env.INFINITEPAY_TIMEOUT_MS);

  return {
    apiUrl: (
      text(env.INFINITEPAY_API_URL) || INFINITEPAY_DEFAULT_API_URL
    ).replace(/\/+$/, ''),
    handle: text(env.INFINITEPAY_HANDLE),
    apiKey: text(env.INFINITEPAY_API_KEY) || null,
    singlePayment:
      text(env.INFINITEPAY_SINGLE_PAYMENT).toLowerCase() === 'true',
    webhookUrl: text(env.INFINITEPAY_WEBHOOK_URL),
    frontendUrl: text(env.FRONTEND_URL).replace(/\/+$/, ''),
    timeoutMs:
      Number.isInteger(timeout) && timeout > 0
        ? timeout
        : INFINITEPAY_DEFAULT_TIMEOUT_MS,
  };
}
