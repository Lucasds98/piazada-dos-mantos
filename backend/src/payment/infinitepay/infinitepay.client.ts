import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';

import { INFINITEPAY_CONFIG, InfinitePayConfig } from './infinitepay.config';

/**
 * Cliente HTTP do Checkout Integrado da InfinitePay. Somente o que a
 * documentação oficial descreve (https://www.infinitepay.io/checkout-documentacao):
 *
 *   POST /links          { handle, items[{quantity, price, description}],
 *                          order_nsu, redirect_url, webhook_url,
 *                          options{ valid_until, payment_methods_enabled,
 *                                   single_payment } }
 *                        options exige X-Api-Key (e aí o handle não vai).
 *                        "O cartão fica sempre ligado. Só o Pix pode ser
 *                        ligado ou desligado": link só de cartão é possível,
 *                        só de Pix não.
 *                        → resposta com "a URL do link" (o corpo não é
 *                          documentado: lemos apenas `url`; a confirmar na
 *                          homologação real)
 *   POST /payment_check  { handle, order_nsu, transaction_nsu, slug }
 *                        → { success, paid, amount, paid_amount,
 *                            installments, capture_method }
 *
 * Valores em centavos. A API Key (X-Api-Key) e o handle nunca são logados
 * nem devolvidos ao cliente.
 */
export interface InfinitePayItem {
  quantity: number;
  price: number;
  description: string;
}

/** Forma escolhida na loja: cartão gera link só de cartão; Pix aceita os dois. */
export type LinkPaymentMethod = 'PIX' | 'CREDIT_CARD';

export interface CreateLinkInput {
  items: InfinitePayItem[];
  orderNsu: string;
  redirectUrl: string;
  /** valid_until: depois dele o link não aceita pagamento */
  validUntil: Date;
  metodo: LinkPaymentMethod;
}

export interface PaymentCheckInput {
  orderNsu: string;
  transactionNsu: string;
  slug: string;
}

export interface PaymentCheckResult {
  success: boolean;
  paid: boolean;
  amount: number | null;
  paidAmount: number | null;
  installments: number | null;
  captureMethod: string | null;
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export const INFINITEPAY_FETCH = Symbol('INFINITEPAY_FETCH');

const UNAVAILABLE =
  'O pagamento online está indisponível no momento. Tente novamente em instantes.';

/** Brasil sem horário de verão desde 2019: Brasília = UTC−3 fixo. */
const BRASILIA_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * valid_until em ISO 8601 com fuso explícito de Brasília, como no exemplo
 * da documentação ("2026-12-31T23:59:59-03:00"), sem milissegundos.
 */
export function toInfinitePayDate(date: Date) {
  const local = new Date(date.getTime() - BRASILIA_OFFSET_MS);

  return `${local.toISOString().slice(0, 19)}-03:00`;
}

const integerOrNull = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) ? value : null;

@Injectable()
export class InfinitePayClient {
  private readonly logger = new Logger(InfinitePayClient.name);
  private readonly fetchFn: FetchFn;

  constructor(
    @Inject(INFINITEPAY_CONFIG)
    private readonly config: InfinitePayConfig | null,
    @Optional() @Inject(INFINITEPAY_FETCH) fetchFn?: FetchFn,
  ) {
    this.fetchFn = fetchFn ?? ((url, init) => fetch(url, init));
  }

  /** Configuração ativa; sem ela, 503 (o resto da aplicação segue normal). */
  get settings(): InfinitePayConfig {
    if (!this.config) {
      throw new ServiceUnavailableException(UNAVAILABLE);
    }

    return this.config;
  }

  get enabled() {
    return this.config !== null;
  }

  /** Links novos exigem a API Key (sem ela não há valid_until). */
  get canCreateLinks() {
    return Boolean(this.config?.apiKey);
  }

  async createLink(input: CreateLinkInput): Promise<{ url: string }> {
    const config = this.settings;

    // Sem API Key a InfinitePay não aceita options: o link nunca venceria
    if (!config.apiKey) {
      this.logger.warn(
        'Link de pagamento não gerado: configure INFINITEPAY_API_KEY (valid_until exige a chave).',
      );
      throw new ServiceUnavailableException(UNAVAILABLE);
    }

    const body = {
      // Com API Key o handle não é enviado (documentação)
      items: input.items,
      order_nsu: input.orderNsu,
      redirect_url: input.redirectUrl,
      webhook_url: config.webhookUrl,
      options: {
        valid_until: toInfinitePayDate(input.validUntil),
        payment_methods_enabled:
          input.metodo === 'CREDIT_CARD'
            ? ['credit_card']
            : ['credit_card', 'pix'],
        ...(config.singlePayment && { single_payment: true }),
      },
    };

    const data = await this.post('/links', body);
    const url = typeof data.url === 'string' ? data.url.trim() : '';

    if (!this.isCheckoutUrl(url)) {
      this.logger.error('Resposta de /links sem URL de checkout válida.');
      throw new BadGatewayException(
        'Não foi possível gerar o link de pagamento. Tente novamente.',
      );
    }

    return { url };
  }

  async paymentCheck(input: PaymentCheckInput): Promise<PaymentCheckResult> {
    const config = this.settings;

    const data = await this.post('/payment_check', {
      handle: config.handle,
      order_nsu: input.orderNsu,
      transaction_nsu: input.transactionNsu,
      slug: input.slug,
    });

    return {
      // Somente true literal conta como confirmação
      success: data.success === true,
      paid: data.paid === true,
      amount: integerOrNull(data.amount),
      paidAmount: integerOrNull(data.paid_amount),
      installments: integerOrNull(data.installments),
      captureMethod:
        typeof data.capture_method === 'string' ? data.capture_method : null,
    };
  }

  private async post(path: string, body: object) {
    const config = this.settings;
    let response: Response;

    try {
      response = await this.fetchFn(`${config.apiUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(config.apiKey && { 'X-Api-Key': config.apiKey }),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (error) {
      const name = (error as { name?: unknown } | null)?.name;
      const timeout = name === 'TimeoutError' || name === 'AbortError';

      this.logger.warn(
        `InfinitePay ${path}: ${timeout ? 'tempo esgotado' : 'falha de conexão'}.`,
      );
      throw new ServiceUnavailableException(
        timeout
          ? 'O serviço de pagamento não respondeu a tempo. Tente novamente.'
          : UNAVAILABLE,
      );
    }

    if (!response.ok) {
      // 403: handle e API Key de contas diferentes (documentação)
      this.logger.warn(`InfinitePay ${path}: HTTP ${response.status}.`);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }

    try {
      const data: unknown = await response.json();

      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return data as Record<string, unknown>;
      }
    } catch {
      // cai no erro abaixo
    }

    this.logger.warn(`InfinitePay ${path}: resposta inválida.`);
    throw new BadGatewayException(
      'O serviço de pagamento devolveu uma resposta inválida.',
    );
  }

  /** HTTPS; HTTP só em loopback (stub local dos testes). */
  private isCheckoutUrl(value: string) {
    try {
      const url = new URL(value);
      const loopback = ['127.0.0.1', 'localhost'].includes(url.hostname);

      return (
        url.protocol === 'https:' || (url.protocol === 'http:' && loopback)
      );
    } catch {
      return false;
    }
  }
}
