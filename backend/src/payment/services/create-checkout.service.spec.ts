import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { InfinitePayClient } from '../infinitepay/infinitepay.client';
import { InfinitePayConfig } from '../infinitepay/infinitepay.config';
import {
  CreateCheckoutService,
  PEDIDO_SEM_PAGAMENTO,
} from './create-checkout.service';
import { ExpireOrdersService } from './expire-orders.service';
import { createFakeDb } from './payment-fake-db.test-utils';

const CONFIG: InfinitePayConfig = {
  apiUrl: 'https://api.checkout.infinitepay.io',
  handle: 'loja-ficticia',
  // Links exigem API Key (valid_until); valor fictício de teste
  apiKey: 'inchk_chave_ficticia_de_teste',
  singlePayment: false,
  webhookUrl: 'https://loja.example/api/payments/infinitepay/webhook',
  frontendUrl: 'https://loja.example',
  timeoutMs: 1000,
};

const CLIENTE = { id: 10, email: 'cliente@teste.local' };
const CHECKOUT_URL = 'https://checkout.infinitepay.io/loja-ficticia/abc';
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function setup(
  overrides: Parameters<typeof createFakeDb>[0] = {},
  config: InfinitePayConfig | null = CONFIG,
) {
  const { db, client } = createFakeDb(overrides);
  const createLink = jest.fn(() => Promise.resolve({ url: CHECKOUT_URL }));
  const infinitePay = new InfinitePayClient(config, jest.fn());
  jest.spyOn(infinitePay, 'createLink').mockImplementation(createLink);
  const expireOrders = {
    expireIfOverdue: jest.fn(() => Promise.resolve('EXPIRADO')),
  };

  const service = new CreateCheckoutService(
    client as unknown as PrismaService,
    infinitePay,
    expireOrders as unknown as ExpireOrdersService,
  );

  return { db, client, service, createLink, expireOrders };
}

describe('CreateCheckoutService', () => {
  it('gera o checkout: valores do pedido em centavos, order_nsu UUID, redirect e status', async () => {
    const { db, service, createLink } = setup();

    await expect(service.execute(CLIENTE, 5)).resolves.toEqual({
      checkoutUrl: CHECKOUT_URL,
      reaproveitado: false,
    });

    expect(createLink).toHaveBeenCalledTimes(1);
    expect(createLink).toHaveBeenCalledWith({
      items: [
        {
          quantity: 1,
          price: 16999,
          description: 'Camisa Athletico — Home 2025 — Tam. M',
        },
        { quantity: 1, price: 2590, description: 'Frete' },
      ],
      orderNsu: db.payment.gatewayOrderNsu,
      redirectUrl: 'https://loja.example/pedido-confirmado/5',
      // valid_until = prazo do pedido; Pix
      validUntil: db.order.expiraEm,
      metodo: 'PIX',
    });
    expect(db.payment.gatewayOrderNsu).toMatch(UUID);
    expect(db.payment).toMatchObject({
      linkValidoAte: db.order.expiraEm,
      checkoutUrl: CHECKOUT_URL,
      gateway: 'INFINITEPAY',
      status: PaymentStatus.PENDING,
    });
    // Pendente → Aguardando pagamento, com histórico
    expect(db.order.status).toBe(OrderStatus.WAITING_PAYMENT);
    expect(db.historico).toEqual([
      expect.objectContaining({
        status: OrderStatus.WAITING_PAYMENT,
        usuario: CLIENTE.email,
      }),
    ]);
  });

  it('order_nsu não previsível: diferente a cada pedido', async () => {
    const a = setup();
    const b = setup();

    await a.service.execute(CLIENTE, 5);
    await b.service.execute(CLIENTE, 5);

    expect(a.db.payment.gatewayOrderNsu).not.toBe(b.db.payment.gatewayOrderNsu);
    expect(a.db.payment.gatewayOrderNsu).not.toContain('PZM');
  });

  it('repetição: reaproveita o checkout sem nova chamada nem novo histórico', async () => {
    const { db, service, createLink } = setup();

    await service.execute(CLIENTE, 5);
    const nsu = db.payment.gatewayOrderNsu;
    const again = await service.execute(CLIENTE, 5);

    expect(again).toEqual({ checkoutUrl: CHECKOUT_URL, reaproveitado: true });
    expect(createLink).toHaveBeenCalledTimes(1);
    expect(db.payment.gatewayOrderNsu).toBe(nsu);
    expect(db.historico).toHaveLength(1);
  });

  it('falha anterior na API: reutiliza o mesmo order_nsu na nova tentativa', async () => {
    const { db, service, createLink } = setup();
    createLink.mockRejectedValueOnce(new ServiceUnavailableException());

    await expect(service.execute(CLIENTE, 5)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    const nsu = db.payment.gatewayOrderNsu;

    // Nada gravado além da reserva do order_nsu
    expect(db.payment.checkoutUrl).toBeNull();
    expect(db.order.status).toBe(OrderStatus.PENDING);
    expect(db.historico).toHaveLength(0);

    await service.execute(CLIENTE, 5);

    expect(db.payment.gatewayOrderNsu).toBe(nsu);
    expect(createLink).toHaveBeenLastCalledWith(
      expect.objectContaining({ orderNsu: nsu }),
    );
  });

  it('pedido de outro cliente → 404 sem chamar a InfinitePay', async () => {
    const { service, createLink } = setup();

    await expect(
      service.execute({ id: 99, email: 'outro@teste.local' }, 5),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(createLink).not.toHaveBeenCalled();
  });

  it.each([
    ['cancelado', { order: { status: OrderStatus.CANCELED } }],
    ['já pago', { payment: { status: PaymentStatus.PAID } }],
    ['pedido Pago', { order: { status: OrderStatus.PAID } }],
    [
      'boleto (fora do checkout)',
      { payment: { metodo: PaymentMethod.BOLETO } },
    ],
    ['dinheiro', { payment: { metodo: PaymentMethod.CASH } }],
  ])('%s → 409 sem chamar a InfinitePay', async (_, overrides) => {
    const { service, createLink } = setup(overrides);

    await expect(service.execute(CLIENTE, 5)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(createLink).not.toHaveBeenCalled();
  });

  it('total divergente dos itens → nenhuma cobrança', async () => {
    const { db, service, createLink } = setup({
      order: { total: new Prisma.Decimal('1.00') },
    });

    await expect(service.execute(CLIENTE, 5)).rejects.toThrow('não conferem');
    expect(createLink).not.toHaveBeenCalled();
    expect(db.payment.gatewayOrderNsu).toBeNull();
  });

  it('configuração ausente → 503 antes de tocar no banco', async () => {
    const { client, service, createLink } = setup({}, null);

    await expect(service.execute(CLIENTE, 5)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(client.order.findFirst).not.toHaveBeenCalled();
    expect(createLink).not.toHaveBeenCalled();
  });

  it('cartão de crédito também é aceito (link só de cartão)', async () => {
    const { service, createLink } = setup({
      payment: { metodo: PaymentMethod.CREDIT_CARD },
    });

    await expect(service.execute(CLIENTE, 5)).resolves.toMatchObject({
      checkoutUrl: CHECKOUT_URL,
    });
    expect(createLink).toHaveBeenCalledWith(
      expect.objectContaining({ metodo: 'CREDIT_CARD' }),
    );
  });

  it('sem API Key → 503 sem reservar order_nsu nem chamar a API', async () => {
    const { db, service, createLink } = setup({}, { ...CONFIG, apiKey: null });

    await expect(service.execute(CLIENTE, 5)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(db.payment.gatewayOrderNsu).toBeNull();
    expect(createLink).not.toHaveBeenCalled();
  });

  describe('prazo de pagamento', () => {
    const minutos = (n: number) => new Date(Date.now() + n * 60 * 1000);

    it('pedido vencido: expira na hora e responde 409 sem link', async () => {
      const { db, service, createLink, expireOrders } = setup({
        order: { expiraEm: minutos(-1) },
      });

      const erro = await service.execute(CLIENTE, 5).catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(ConflictException);
      expect((erro as ConflictException).getResponse()).toMatchObject({
        code: 'PRAZO_PAGAMENTO_ENCERRADO',
      });
      expect(expireOrders.expireIfOverdue).toHaveBeenCalledWith(
        5,
        expect.any(Date),
      );
      expect(createLink).not.toHaveBeenCalled();
      expect(db.payment.gatewayOrderNsu).toBeNull();
    });

    it('menos de 5 minutos de prazo: nenhum link novo', async () => {
      const { db, service, createLink, expireOrders } = setup({
        order: { expiraEm: minutos(4) },
      });

      await expect(service.execute(CLIENTE, 5)).rejects.toMatchObject({
        response: { code: 'PRAZO_PAGAMENTO_ENCERRADO' },
      });
      expect(createLink).not.toHaveBeenCalled();
      expect(expireOrders.expireIfOverdue).not.toHaveBeenCalled();
      expect(db.payment.gatewayOrderNsu).toBeNull();
    });

    it('link já emitido com menos de 5 minutos de validade: não é reaproveitado', async () => {
      const { service, createLink } = setup({
        order: {
          status: OrderStatus.WAITING_PAYMENT,
          expiraEm: minutos(3),
        },
        payment: {
          gatewayOrderNsu: '7d1c4a3e-1111-4c8a-9a39-000000000001',
          checkoutUrl: CHECKOUT_URL,
          linkValidoAte: minutos(3),
        },
      });

      await expect(service.execute(CLIENTE, 5)).rejects.toMatchObject({
        response: { code: 'PRAZO_PAGAMENTO_ENCERRADO' },
      });
      expect(createLink).not.toHaveBeenCalled();
    });

    it('link já emitido e válido: reaproveitado', async () => {
      const { service, createLink } = setup({
        order: { status: OrderStatus.WAITING_PAYMENT },
        payment: {
          gatewayOrderNsu: '7d1c4a3e-1111-4c8a-9a39-000000000001',
          checkoutUrl: CHECKOUT_URL,
          linkValidoAte: minutos(60),
        },
      });

      await expect(service.execute(CLIENTE, 5)).resolves.toEqual({
        checkoutUrl: CHECKOUT_URL,
        reaproveitado: true,
      });
      expect(createLink).not.toHaveBeenCalled();
    });

    it('prazo acabou durante a chamada à InfinitePay: link não é gravado', async () => {
      const { db, service, createLink } = setup({
        order: { expiraEm: minutos(6) },
      });
      // Só o relógio (Date) é falso; promessas e timers seguem reais
      jest.useFakeTimers({
        now: Date.now(),
        doNotFake: [
          'nextTick',
          'setImmediate',
          'clearImmediate',
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'queueMicrotask',
          'hrtime',
          'performance',
        ],
      });
      createLink.mockImplementationOnce(() => {
        // O relógio passa do prazo enquanto a InfinitePay responde
        jest.setSystemTime(Date.now() + 7 * 60 * 1000);
        return Promise.resolve({ url: CHECKOUT_URL });
      });

      try {
        await expect(service.execute(CLIENTE, 5)).rejects.toMatchObject({
          response: { code: 'PRAZO_PAGAMENTO_ENCERRADO' },
        });
      } finally {
        jest.useRealTimers();
      }

      expect(db.payment.checkoutUrl).toBeNull();
      expect(db.order.status).toBe(OrderStatus.PENDING);
    });
  });

  describe('pedido cancelado', () => {
    it('sem link: 409 sem chamar a InfinitePay', async () => {
      const { db, service, createLink } = setup({
        order: { status: OrderStatus.CANCELED },
      });

      const resultado = service.execute(CLIENTE, 5);

      await expect(resultado).rejects.toBeInstanceOf(ConflictException);
      await expect(resultado).rejects.toThrow(PEDIDO_SEM_PAGAMENTO);
      expect(createLink).not.toHaveBeenCalled();
      expect(db.payment.gatewayOrderNsu).toBeNull();
    });

    it('com link já emitido: o link antigo NÃO é reaproveitado (409)', async () => {
      const { service, createLink } = setup({
        order: { status: OrderStatus.CANCELED },
        payment: {
          gatewayOrderNsu: '6f1c2d3e-0000-4000-8000-000000000001',
          checkoutUrl: CHECKOUT_URL,
        },
      });

      await expect(service.execute(CLIENTE, 5)).rejects.toThrow(
        PEDIDO_SEM_PAGAMENTO,
      );
      expect(createLink).not.toHaveBeenCalled();
    });

    it('cancelado DURANTE a chamada à InfinitePay: link não é gravado nem devolvido', async () => {
      const { db, client, service, createLink } = setup();
      createLink.mockImplementationOnce(() => {
        // Admin cancela enquanto a API responde
        db.order.status = OrderStatus.CANCELED;

        return Promise.resolve({ url: CHECKOUT_URL });
      });

      await expect(service.execute(CLIENTE, 5)).rejects.toThrow(
        PEDIDO_SEM_PAGAMENTO,
      );

      // Status conferido com o pedido travado (mesmo lock do cancelamento)
      expect(client.$queryRaw).toHaveBeenCalled();
      expect(db.payment.checkoutUrl).toBeNull();
      expect(db.order.status).toBe(OrderStatus.CANCELED);
      expect(db.historico).toHaveLength(0);

      // Nova tentativa continua recusada e não chama a API
      await expect(service.execute(CLIENTE, 5)).rejects.toThrow(
        PEDIDO_SEM_PAGAMENTO,
      );
      expect(createLink).toHaveBeenCalledTimes(1);
    });
  });
});
