import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';

import { RegisterOrderNotificationService } from '../../order-notification/services/register-order-notification.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  InfinitePayClient,
  PaymentCheckResult,
} from '../infinitepay/infinitepay.client';
import { InfinitePayConfig } from '../infinitepay/infinitepay.config';
import { ConfirmPaymentService } from './confirm-payment.service';
import { createFakeDb } from './payment-fake-db.test-utils';

const CONFIG: InfinitePayConfig = {
  apiUrl: 'https://api.checkout.infinitepay.io',
  handle: 'loja-ficticia',
  apiKey: null,
  singlePayment: false,
  webhookUrl: 'https://loja.example/api/payments/infinitepay/webhook',
  frontendUrl: 'https://loja.example',
  timeoutMs: 1000,
};

const NSU = '7d1c4a3e-1111-4c8a-9a39-000000000001';
const TX = 'b1f0e8d2-2222-4c8a-9a39-000000000002';
const NOTICE = { orderNsu: NSU, transactionNsu: TX, slug: 'abc123' };

// Total do pedido de teste: R$ 195,89
const PAID: PaymentCheckResult = {
  success: true,
  paid: true,
  amount: 19589,
  paidAmount: 19589,
  installments: 1,
  captureMethod: 'pix',
};

function setup(
  overrides: Parameters<typeof createFakeDb>[0] = {},
  check: PaymentCheckResult = PAID,
  config: InfinitePayConfig | null = CONFIG,
) {
  const { db, client } = createFakeDb({
    ...overrides,
    order: { status: OrderStatus.WAITING_PAYMENT, ...overrides.order },
    payment: {
      gatewayOrderNsu: NSU,
      checkoutUrl: 'https://checkout.infinitepay.io/x',
      gateway: 'INFINITEPAY',
      ...overrides.payment,
    },
  });
  const infinitePay = new InfinitePayClient(config, jest.fn());
  const paymentCheck = jest
    .spyOn(infinitePay, 'paymentCheck')
    .mockResolvedValue(check);

  const service = new ConfirmPaymentService(
    client as unknown as PrismaService,
    infinitePay,
    // Avisos de encomenda: cobertos em order-notification/
    {
      orderPaid: () => Promise.resolve(),
    } as unknown as RegisterOrderNotificationService,
  );

  return { db, client, service, paymentCheck };
}

describe('ConfirmPaymentService — só o payment_check confirma', () => {
  it('pago e conferido: pagamento PAID, pedido Pago, histórico da InfinitePay', async () => {
    const { db, service, paymentCheck } = setup();

    await expect(service.verify(NOTICE, 'webhook')).resolves.toEqual({
      resultado: 'CONFIRMADO',
      orderId: 5,
    });

    expect(paymentCheck).toHaveBeenCalledWith(NOTICE);
    expect(db.payment).toMatchObject({
      status: PaymentStatus.PAID,
      transactionId: TX,
      gatewaySlug: 'abc123',
      metodo: PaymentMethod.PIX,
    });
    expect(db.payment.pagoEm).toBeInstanceOf(Date);
    expect(db.order.status).toBe(OrderStatus.PAID);
    expect(db.historico).toEqual([
      expect.objectContaining({
        status: OrderStatus.PAID,
        usuario: 'InfinitePay',
        descricao: expect.stringContaining('Pix') as string,
      }),
    ]);
    // Travado como o cancelamento da E7.6: ao registrar o aviso e ao confirmar
    expect(db.locks).toEqual([5, 5]);
  });

  it('também confirma pedido ainda Pendente', async () => {
    const { db, service } = setup({ order: { status: OrderStatus.PENDING } });

    await service.verify(NOTICE, 'webhook');

    expect(db.order.status).toBe(OrderStatus.PAID);
  });

  it('paid_amount maior (juros do parcelamento) é aceito e registrado', async () => {
    const { db, service } = setup(
      {},
      {
        ...PAID,
        paidAmount: 21000,
        installments: 6,
        captureMethod: 'credit_card',
      },
    );

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'CONFIRMADO',
    });
    expect(db.payment.metodo).toBe(PaymentMethod.CREDIT_CARD);
    expect(db.payment.payload).toMatchObject({
      amount: 19589,
      paidAmount: 21000,
      installments: 6,
    });
    expect(db.historico[0].descricao).toContain('cartão de crédito, 6x');
  });

  it.each([
    ['paid: false', { ...PAID, paid: false }],
    ['success: false (dados divergentes)', { ...PAID, success: false }],
  ])('%s → nada muda (só o aviso fica registrado)', async (_, check) => {
    const { db, service, client } = setup({}, check);

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'NAO_CONFIRMADO',
    });
    expect(db.payment.status).toBe(PaymentStatus.PENDING);
    expect(db.order.status).toBe(OrderStatus.WAITING_PAYMENT);
    // Única gravação: o aviso (para a expiração conferir depois)
    expect(client.payment.update).toHaveBeenCalledTimes(1);
    expect(db.payment.payload).toMatchObject({
      avisos: [{ transactionNsu: TX, slug: 'abc123' }],
    });
    expect(db.historico).toHaveLength(0);
  });

  it('valor original divergente → não confirma; alerta registrado uma vez', async () => {
    const { db, service } = setup({}, { ...PAID, amount: 100 });

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'VALOR_DIVERGENTE',
    });
    await service.verify(NOTICE, 'webhook');

    expect(db.payment.status).toBe(PaymentStatus.PENDING);
    expect(db.order.status).toBe(OrderStatus.WAITING_PAYMENT);
    expect(db.historico).toHaveLength(1);
    expect(db.historico[0].descricao).toContain('valor original divergente');
  });

  it('amount ausente na resposta → não confirma', async () => {
    const { db, service } = setup({}, { ...PAID, amount: null });

    await service.verify(NOTICE, 'webhook');

    expect(db.payment.status).toBe(PaymentStatus.PENDING);
  });

  it('evento duplicado: não duplica alteração nem histórico', async () => {
    const { db, service, client } = setup();

    await service.verify(NOTICE, 'webhook');
    const second = await service.verify(NOTICE, 'webhook');
    const third = await service.verify(NOTICE, 'retorno');

    expect(second.resultado).toBe('JA_CONFIRMADO');
    expect(third.resultado).toBe('JA_CONFIRMADO');
    // Aviso registrado uma vez + confirmação uma vez
    expect(client.payment.update).toHaveBeenCalledTimes(2);
    expect(client.order.update).toHaveBeenCalledTimes(1);
    expect(db.historico).toHaveLength(1);
  });

  it('retorno do cliente com pagamento já confirmado não consulta de novo', async () => {
    const { service, paymentCheck } = setup({
      payment: { status: PaymentStatus.PAID, transactionId: TX },
    });

    await expect(service.verify(NOTICE, 'retorno')).resolves.toMatchObject({
      resultado: 'JA_CONFIRMADO',
    });
    expect(paymentCheck).not.toHaveBeenCalled();
  });

  it('evento atrasado em pedido CANCELADO: pedido não avança; caso sinalizado', async () => {
    const { db, service } = setup({ order: { status: OrderStatus.CANCELED } });

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'PAGO_EM_PEDIDO_CANCELADO',
    });
    // Duplicado: sem novo histórico
    await service.verify(NOTICE, 'webhook');

    expect(db.order.status).toBe(OrderStatus.CANCELED);
    // O dinheiro foi recebido: o pagamento fica registrado para o estorno
    expect(db.payment.status).toBe(PaymentStatus.PAID);
    expect(db.historico).toHaveLength(1);
    expect(db.historico[0]).toMatchObject({
      status: OrderStatus.CANCELED,
      usuario: 'InfinitePay',
    });
    expect(db.historico[0].descricao).toContain('estorno manualmente');
    expect(db.historico[0].descricao).toContain('pedido CANCELADO');
    expect(db.historico[0].descricao).toContain('não foi baixado de novo');
  });

  it('evento atrasado em pedido EXPIRADO: continua cancelado, alerta diz expiração', async () => {
    const { db, service } = setup({
      order: {
        status: OrderStatus.CANCELED,
        motivoCancelamento: CancellationReason.EXPIRACAO,
      },
    });

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'PAGO_EM_PEDIDO_CANCELADO',
    });

    expect(db.order.status).toBe(OrderStatus.CANCELED);
    expect(db.historico).toHaveLength(1);
    expect(db.historico[0].descricao).toContain('EXPIRADO');
  });

  it('avisos: sem duplicar e só os 5 mais recentes', async () => {
    const { db, service } = setup({}, { ...PAID, paid: false });

    for (let i = 0; i < 7; i++) {
      const notice = { ...NOTICE, transactionNsu: `tx-${i}` };
      await service.verify(notice, 'webhook');
      await service.verify(notice, 'retorno');
    }

    const avisos = ConfirmPaymentService.noticesOf(db.payment.payload);
    expect(avisos.map((aviso) => aviso.transactionNsu)).toEqual([
      'tx-2',
      'tx-3',
      'tx-4',
      'tx-5',
      'tx-6',
    ]);
  });

  it('reverificação não registra aviso de novo', async () => {
    const { client, service } = setup({}, { ...PAID, paid: false });

    await service.verify(NOTICE, 'reverificacao');

    expect(client.payment.update).not.toHaveBeenCalled();
  });

  it('InfinitePay fora do ar: o aviso fica registrado mesmo assim', async () => {
    const { db, service, paymentCheck } = setup();
    paymentCheck.mockRejectedValue(new ServiceUnavailableException());

    await expect(service.verify(NOTICE, 'webhook')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    expect(ConfirmPaymentService.noticesOf(db.payment.payload)).toEqual([
      expect.objectContaining({ transactionNsu: TX, slug: 'abc123' }),
    ]);
    expect(db.order.status).toBe(OrderStatus.WAITING_PAYMENT);
  });

  it('noticesOf ignora entradas inválidas', () => {
    expect(
      ConfirmPaymentService.noticesOf({
        avisos: [
          { transactionNsu: 'ok-1', slug: 's1', recebidoEm: 'x' },
          { transactionNsu: 'com espaço', slug: 's2' },
          'texto',
          null,
          { slug: 's3' },
        ],
      }),
    ).toEqual([{ transactionNsu: 'ok-1', slug: 's1', recebidoEm: 'x' }]);
    expect(ConfirmPaymentService.noticesOf(null)).toEqual([]);
  });

  it('pedido já em preparação: pagamento registrado, status não retrocede', async () => {
    const { db, service } = setup({
      order: { status: OrderStatus.PROCESSING },
    });

    await service.verify(NOTICE, 'webhook');

    expect(db.order.status).toBe(OrderStatus.PROCESSING);
    expect(db.historico).toHaveLength(0);
  });

  it('segunda transação paga para o mesmo pedido → alerta único', async () => {
    const { db, service } = setup({
      order: { status: OrderStatus.PAID },
      payment: { status: PaymentStatus.PAID, transactionId: 'outra-transacao' },
    });

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'PAGAMENTO_EXTRA',
    });
    await service.verify(NOTICE, 'webhook');

    expect(db.payment.transactionId).toBe('outra-transacao');
    expect(db.historico).toHaveLength(1);
    expect(db.historico[0].descricao).toContain('novo pagamento confirmado');
  });

  it('webhook posterior (estorno/cancelamento) sem confirmação → só sinaliza, uma vez', async () => {
    const { db, service } = setup(
      {
        order: { status: OrderStatus.PAID },
        payment: { status: PaymentStatus.PAID, transactionId: TX },
      },
      { ...PAID, paid: false },
    );

    await expect(service.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'CONFIRMACAO_REVOGADA',
    });
    await service.verify(NOTICE, 'webhook');

    expect(db.payment.status).toBe(PaymentStatus.PAID);
    expect(db.order.status).toBe(OrderStatus.PAID);
    expect(db.historico).toHaveLength(1);
  });

  it('order_nsu desconhecido (webhook falso) → 404 sem consultar a InfinitePay', async () => {
    const { service, paymentCheck } = setup();

    await expect(
      service.verify({ ...NOTICE, orderNsu: 'nsu-inventado' }, 'webhook'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(paymentCheck).not.toHaveBeenCalled();
  });

  it.each([
    ['sem transaction_nsu', { ...NOTICE, transactionNsu: undefined }],
    ['slug com espaço', { ...NOTICE, slug: 'abc 123' }],
    ['order_nsu numérico', { ...NOTICE, orderNsu: 123 }],
    ['identificador gigante', { ...NOTICE, slug: 'a'.repeat(129) }],
  ])('%s → 400', async (_, notice) => {
    const { service, paymentCheck } = setup();

    await expect(
      service.verify(notice as unknown as typeof NOTICE, 'webhook'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(paymentCheck).not.toHaveBeenCalled();
  });

  it('InfinitePay indisponível → 503 e nada muda (o webhook será reenviado)', async () => {
    const { db, service, paymentCheck } = setup();
    paymentCheck.mockRejectedValue(new ServiceUnavailableException());

    await expect(service.verify(NOTICE, 'webhook')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(db.payment.status).toBe(PaymentStatus.PENDING);
  });

  it('sem configuração → 503', async () => {
    const { service } = setup({}, PAID, null);

    await expect(service.verify(NOTICE, 'webhook')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('comprovante só é guardado se for HTTPS', async () => {
    const a = setup();
    await a.service.verify(
      { ...NOTICE, receiptUrl: 'javascript:alert(1)' },
      'webhook',
    );
    expect(a.db.payment.comprovanteUrl).toBeNull();

    const b = setup();
    await b.service.verify(
      { ...NOTICE, receiptUrl: 'https://comprovante.example/1' },
      'webhook',
    );
    expect(b.db.payment.comprovanteUrl).toBe('https://comprovante.example/1');
  });
});
