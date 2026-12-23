import {
  BadGatewayException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { buildChargeItems, toCents } from './infinitepay.amount';
import { InfinitePayClient, toInfinitePayDate } from './infinitepay.client';
import {
  InfinitePayConfig,
  loadInfinitePayConfig,
  missingInfinitePayConfig,
} from './infinitepay.config';

const CONFIG: InfinitePayConfig = {
  apiUrl: 'https://api.checkout.infinitepay.io',
  handle: 'loja-ficticia',
  apiKey: null,
  singlePayment: false,
  webhookUrl: 'https://loja.example/api/payments/infinitepay/webhook',
  frontendUrl: 'https://loja.example',
  timeoutMs: 50,
};

const SECRET_KEY = 'inchk_chave_ficticia_de_teste';

/** Links exigem a API Key (options/valid_until). */
const LINK_CONFIG: InfinitePayConfig = { ...CONFIG, apiKey: SECRET_KEY };

const json = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

type Call = [string, RequestInit];

function sentBody(fetchFn: jest.Mock): Record<string, unknown> {
  const [, init] = fetchFn.mock.calls[0] as Call;

  return JSON.parse(init.body as string) as Record<string, unknown>;
}

function sentHeaders(fetchFn: jest.Mock) {
  const [, init] = fetchFn.mock.calls[0] as Call;

  return init.headers as Record<string, string>;
}

const LINK = {
  items: [{ quantity: 2, price: 16999, description: 'Camisa — Home — Tam. M' }],
  orderNsu: '7d1c4a3e-1111-4c8a-9a39-000000000001',
  redirectUrl: 'https://loja.example/pedido-confirmado/5',
  // 20/12/2026 12:00 em Brasília
  validUntil: new Date('2026-12-20T15:00:00.000Z'),
  metodo: 'PIX' as const,
};

describe('InfinitePay — configuração', () => {
  const ENV = {
    INFINITEPAY_HANDLE: 'loja-ficticia',
    INFINITEPAY_WEBHOOK_URL:
      'https://loja.example/api/payments/infinitepay/webhook',
    FRONTEND_URL: 'https://loja.example/',
  };

  it('completa: valores padrão e barras finais removidas', () => {
    expect(loadInfinitePayConfig(ENV)).toEqual({
      apiUrl: 'https://api.checkout.infinitepay.io',
      handle: 'loja-ficticia',
      apiKey: null,
      singlePayment: false,
      webhookUrl: ENV.INFINITEPAY_WEBHOOK_URL,
      frontendUrl: 'https://loja.example',
      timeoutMs: 8000,
    });
  });

  it.each([
    ['true', true],
    ['TRUE', true],
    ['false', false],
    ['1', false],
  ])('INFINITEPAY_SINGLE_PAYMENT=%s → %s', (valor, esperado) => {
    expect(
      loadInfinitePayConfig({ ...ENV, INFINITEPAY_SINGLE_PAYMENT: valor })
        ?.singlePayment,
    ).toBe(esperado);
  });

  it('ausente → null e lista só os NOMES das variáveis', () => {
    expect(loadInfinitePayConfig({})).toBeNull();
    expect(missingInfinitePayConfig({})).toEqual([
      'INFINITEPAY_HANDLE',
      'INFINITEPAY_WEBHOOK_URL',
      'FRONTEND_URL',
    ]);
  });

  it.each([
    ['handle com $', { INFINITEPAY_HANDLE: '$loja' }],
    ['handle com espaço', { INFINITEPAY_HANDLE: 'minha loja' }],
    ['webhook inválido', { INFINITEPAY_WEBHOOK_URL: 'nao-e-url' }],
    ['API URL inválida', { INFINITEPAY_API_URL: 'ftp://x' }],
  ])('%s → desativado', (_, override) => {
    expect(loadInfinitePayConfig({ ...ENV, ...override })).toBeNull();
  });

  it('API Key e timeout opcionais', () => {
    const config = loadInfinitePayConfig({
      ...ENV,
      INFINITEPAY_API_KEY: SECRET_KEY,
      INFINITEPAY_TIMEOUT_MS: '3000',
      INFINITEPAY_API_URL: 'http://127.0.0.1:3098/',
    });

    expect(config).toMatchObject({
      apiKey: SECRET_KEY,
      timeoutMs: 3000,
      apiUrl: 'http://127.0.0.1:3098',
    });
  });
});

describe('InfinitePay — valores em centavos', () => {
  const order = (
    overrides: Partial<Parameters<typeof buildChargeItems>[0]>,
  ) => ({
    codigo: 'PZM-20261219-AAAA',
    frete: new Prisma.Decimal('25.90'),
    desconto: new Prisma.Decimal(0),
    total: new Prisma.Decimal('365.88'),
    itens: [
      {
        nomeProduto: 'Camisa Athletico',
        variante: 'Home 2025',
        tamanho: 'M',
        quantidade: 2,
        precoUnitario: new Prisma.Decimal('169.99'),
      },
    ],
    ...overrides,
  });

  it('toCents sem erro de ponto flutuante', () => {
    expect(toCents(new Prisma.Decimal('169.99'))).toBe(16999);
    expect(toCents('0.10')).toBe(10);
    expect(toCents(1)).toBe(100);
    expect(() => toCents('1.005')).toThrow();
  });

  it('itens do snapshot + frete; soma = total', () => {
    expect(buildChargeItems(order({}))).toEqual([
      {
        quantity: 2,
        price: 16999,
        description: 'Camisa Athletico — Home 2025 — Tam. M',
      },
      { quantity: 1, price: 2590, description: 'Frete' },
    ]);
  });

  it('frete grátis não vira item', () => {
    const items = buildChargeItems(
      order({
        frete: new Prisma.Decimal(0),
        total: new Prisma.Decimal('339.98'),
      }),
    );

    expect(items).toHaveLength(1);
  });

  it('soma divergente do total → nenhuma cobrança', () => {
    expect(() =>
      buildChargeItems(order({ total: new Prisma.Decimal('365.87') })),
    ).toThrow('não conferem');
  });

  it('desconto (sem item negativo possível) → 409', () => {
    expect(() =>
      buildChargeItems(order({ desconto: new Prisma.Decimal('10') })),
    ).toThrow('desconto');
  });

  it('abaixo de R$ 1,00 → 409', () => {
    expect(() =>
      buildChargeItems(
        order({
          frete: new Prisma.Decimal(0),
          total: new Prisma.Decimal('0.99'),
          itens: [
            {
              nomeProduto: 'X',
              variante: 'Y',
              tamanho: 'P',
              quantidade: 1,
              precoUnitario: new Prisma.Decimal('0.99'),
            },
          ],
        }),
      ),
    ).toThrow('R$ 1,00');
  });

  it('descrição limitada a 120 caracteres', () => {
    const [item] = buildChargeItems(
      order({
        frete: new Prisma.Decimal(0),
        total: new Prisma.Decimal('339.98'),
        itens: [
          {
            nomeProduto: 'N'.repeat(200),
            variante: 'V',
            tamanho: 'M',
            quantidade: 2,
            precoUnitario: new Prisma.Decimal('169.99'),
          },
        ],
      }),
    );

    expect(item.description).toHaveLength(120);
  });
});

describe('InfinitePayClient', () => {
  let logs: jest.SpyInstance[];

  beforeEach(() => {
    logs = (['log', 'warn', 'error'] as const).map((level) =>
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
    );
  });

  afterEach(() => {
    // Nenhum log contém a API Key ou o handle
    for (const spy of logs) {
      const text = JSON.stringify(spy.mock.calls);

      expect(text).not.toContain(SECRET_KEY);
      expect(text).not.toContain(CONFIG.handle);
      spy.mockRestore();
    }
  });

  describe('POST /links', () => {
    it('sem API Key → 503 sem chamar a API (link sem valid_until nunca é emitido)', async () => {
      const fetchFn = jest.fn();
      const client = new InfinitePayClient(CONFIG, fetchFn);

      expect(client.canCreateLinks).toBe(false);
      await expect(client.createLink(LINK)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('Pix: X-Api-Key, sem handle, itens em centavos, valid_until e Pix + cartão', async () => {
      const fetchFn = jest.fn(() =>
        json(200, { url: 'https://checkout.infinitepay.io/loja/abc' }),
      );
      const client = new InfinitePayClient(LINK_CONFIG, fetchFn);

      expect(client.canCreateLinks).toBe(true);
      await expect(client.createLink(LINK)).resolves.toEqual({
        url: 'https://checkout.infinitepay.io/loja/abc',
      });

      const [url, init] = fetchFn.mock.calls[0] as unknown as Call;
      expect(url).toBe('https://api.checkout.infinitepay.io/links');
      expect(init.method).toBe('POST');
      expect(sentHeaders(fetchFn)['X-Api-Key']).toBe(SECRET_KEY);
      expect(sentBody(fetchFn)).toEqual({
        items: LINK.items,
        order_nsu: LINK.orderNsu,
        redirect_url: LINK.redirectUrl,
        webhook_url: CONFIG.webhookUrl,
        options: {
          valid_until: '2026-12-20T12:00:00-03:00',
          // A InfinitePay não permite link só de Pix: cartão fica ligado
          payment_methods_enabled: ['credit_card', 'pix'],
        },
      });
    });

    it('cartão: link aceita somente cartão', async () => {
      const fetchFn = jest.fn(() =>
        json(200, { url: 'https://checkout.infinitepay.io/loja/abc' }),
      );
      const client = new InfinitePayClient(LINK_CONFIG, fetchFn);

      await client.createLink({ ...LINK, metodo: 'CREDIT_CARD' });

      expect(sentBody(fetchFn).options).toEqual({
        valid_until: '2026-12-20T12:00:00-03:00',
        payment_methods_enabled: ['credit_card'],
      });
    });

    it('single_payment só quando ligado na configuração', async () => {
      const fetchFn = jest.fn(() =>
        json(200, { url: 'https://checkout.infinitepay.io/loja/abc' }),
      );
      const client = new InfinitePayClient(
        { ...LINK_CONFIG, singlePayment: true },
        fetchFn,
      );

      await client.createLink(LINK);

      expect(sentBody(fetchFn).options).toMatchObject({ single_payment: true });
    });

    it.each([
      ['sem url', {}],
      ['url não HTTPS', { url: 'http://checkout.example/abc' }],
      ['url inválida', { url: 'javascript:alert(1)' }],
    ])('resposta %s → 502', async (_, body) => {
      const client = new InfinitePayClient(LINK_CONFIG, () => json(200, body));

      await expect(client.createLink(LINK)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });

    it('HTTP de erro (ex.: external_checkout_not_enabled) → 503', async () => {
      const client = new InfinitePayClient(LINK_CONFIG, () =>
        json(422, { error: 'external_checkout_not_enabled' }),
      );

      await expect(client.createLink(LINK)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });

    it('timeout → 503 com mensagem de tempo esgotado', async () => {
      const fetchFn = jest.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason as Error),
          );
        });
      });
      const client = new InfinitePayClient(LINK_CONFIG, fetchFn);

      await expect(client.createLink(LINK)).rejects.toThrow(
        'não respondeu a tempo',
      );
    });

    it('falha de rede → 503', async () => {
      const client = new InfinitePayClient(LINK_CONFIG, () =>
        Promise.reject(new TypeError('fetch failed')),
      );

      await expect(client.createLink(LINK)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });

    it('JSON inválido → 502', async () => {
      const client = new InfinitePayClient(LINK_CONFIG, () =>
        Promise.resolve(new Response('<html>', { status: 200 })),
      );

      await expect(client.createLink(LINK)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });

    it('sem configuração → 503 sem chamar a API', async () => {
      const fetchFn = jest.fn();
      const client = new InfinitePayClient(null, fetchFn);

      expect(client.enabled).toBe(false);
      await expect(client.createLink(LINK)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(fetchFn).not.toHaveBeenCalled();
    });
  });

  describe('valid_until', () => {
    it.each([
      ['2026-12-20T15:00:00.000Z', '2026-12-20T12:00:00-03:00'],
      ['2026-12-21T02:30:45.999Z', '2026-12-20T23:30:45-03:00'],
      ['2027-01-01T01:00:00.000Z', '2026-12-31T22:00:00-03:00'],
    ])('%s → %s (Brasília, sem milissegundos)', (utc, esperado) => {
      expect(toInfinitePayDate(new Date(utc))).toBe(esperado);
    });
  });

  describe('POST /payment_check', () => {
    const INPUT = {
      orderNsu: LINK.orderNsu,
      transactionNsu: 'b1f0e8d2-2222-4c8a-9a39-000000000002',
      slug: 'abc123',
    };

    it('envia handle + os 3 identificadores e lê a resposta documentada', async () => {
      const fetchFn = jest.fn(() =>
        json(200, {
          success: true,
          paid: true,
          amount: 1500,
          paid_amount: 1510,
          installments: 1,
          capture_method: 'pix',
        }),
      );
      const client = new InfinitePayClient(
        { ...CONFIG, apiKey: SECRET_KEY },
        fetchFn,
      );

      await expect(client.paymentCheck(INPUT)).resolves.toEqual({
        success: true,
        paid: true,
        amount: 1500,
        paidAmount: 1510,
        installments: 1,
        captureMethod: 'pix',
      });
      // payment_check sempre leva o handle (mesmo com API Key)
      expect(sentBody(fetchFn)).toEqual({
        handle: 'loja-ficticia',
        order_nsu: INPUT.orderNsu,
        transaction_nsu: INPUT.transactionNsu,
        slug: 'abc123',
      });
    });

    it('somente true literal confirma (strings e ausentes não)', async () => {
      const client = new InfinitePayClient(CONFIG, () =>
        json(200, { success: 'true', paid: 'true', amount: '1500' }),
      );

      await expect(client.paymentCheck(INPUT)).resolves.toMatchObject({
        success: false,
        paid: false,
        amount: null,
      });
    });

    it('403 (handle e chave de contas diferentes) → 503', async () => {
      const client = new InfinitePayClient(CONFIG, () => json(403, {}));

      await expect(client.paymentCheck(INPUT)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});
