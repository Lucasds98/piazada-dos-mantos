import {
  ConflictException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  ProductAvailability,
} from '@prisma/client';

import {
  InfinitePayClient,
  PaymentCheckResult,
} from '../payment/infinitepay/infinitepay.client';
import { InfinitePayConfig } from '../payment/infinitepay/infinitepay.config';
import { ConfirmPaymentService } from '../payment/services/confirm-payment.service';
import { createFakeDb } from '../payment/services/payment-fake-db.test-utils';
import { PrismaService } from '../prisma/prisma.service';

import {
  PreorderMail,
  PreorderMailClient,
  PreorderMailResult,
} from './email/preorder-mail.client';
import { OrderNotificationConfig } from './order-notification.config';
import { itemsOf } from './order-notification.content';
import { OrderNotificationScheduler } from './order-notification.scheduler';
import {
  TEST_CONFIG,
  createNotificationDb,
  fakeItem,
} from './order-notification.test-utils';
import { FindOrderNotificationService } from './services/find-order-notification.service';
import { RegisterOrderNotificationService } from './services/register-order-notification.service';
import { ResendOrderNotificationService } from './services/resend-order-notification.service';
import { SendOrderNotificationsService } from './services/send-order-notifications.service';

const { PRONTA_ENTREGA, SOB_ENCOMENDA } = ProductAvailability;
const MINUTO = 60 * 1000;
const ADMIN = { email: 'admin@teste.local' };
const NOTICE = { orderNsu: 'nsu-1', transactionNsu: 'tx-1', slug: 'abc' };
const PAID: PaymentCheckResult = {
  success: true,
  paid: true,
  amount: 19589,
  paidAmount: 19589,
  installments: 1,
  captureMethod: 'pix',
};

const ENVIADO: PreorderMailResult = { resultado: 'ENVIADO' };
const falha = (
  resultado: 'TEMPORARIA' | 'DEFINITIVA' | 'INCERTO',
): PreorderMailResult => ({
  resultado,
  erroCodigo: 'SMTP_TESTE',
  erro: 'motivo de teste',
});

/** Pagamento real (ConfirmPaymentService) + avisos + envio simulado. */
function setup({
  itens = [fakeItem(1, SOB_ENCOMENDA)],
  config = {},
  check = PAID,
  order = {},
}: {
  itens?: ReturnType<typeof fakeItem>[];
  config?: Partial<OrderNotificationConfig>;
  check?: PaymentCheckResult;
  order?: Parameters<typeof createFakeDb>[0] extends infer T
    ? NonNullable<T> extends { order?: infer O }
      ? O
      : never
    : never;
} = {}) {
  const cfg = { ...TEST_CONFIG, ...config };
  const pay = createFakeDb({
    order: { status: OrderStatus.WAITING_PAYMENT, ...order },
    payment: { gatewayOrderNsu: NOTICE.orderNsu },
  });
  const avisos = createNotificationDb(itens);
  // O pagamento e o aviso usam a mesma transação
  Object.assign(pay.client, {
    orderItem: avisos.client.orderItem,
    orderNotification: avisos.client.orderNotification,
    $executeRaw: avisos.client.$executeRaw,
  });

  const infinitePay = new InfinitePayClient(
    { handle: 'loja' } as InfinitePayConfig,
    jest.fn(),
  );
  jest.spyOn(infinitePay, 'paymentCheck').mockResolvedValue(check);

  const prisma = avisos.client as unknown as PrismaService;
  const send = jest.fn((mail: PreorderMail) => {
    void mail;

    return Promise.resolve(ENVIADO);
  });
  const find = new FindOrderNotificationService(prisma, cfg);
  const sender = new SendOrderNotificationsService(
    prisma,
    { send } as unknown as PreorderMailClient,
    cfg,
  );

  return {
    ...avisos,
    pay: pay.db,
    send,
    find,
    sender,
    scheduler: new OrderNotificationScheduler(sender, cfg),
    resend: new ResendOrderNotificationService(prisma, find, cfg),
    confirm: new ConfirmPaymentService(
      pay.client as unknown as PrismaService,
      infinitePay,
      new RegisterOrderNotificationService(cfg),
    ),
  };
}

const depois = (minutos: number) => new Date(Date.now() + minutos * MINUTO);

beforeEach(() => {
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe('Registro do aviso na confirmação do pagamento', () => {
  it('pedido pago com encomenda gera uma notificação pendente (nada é enviado ali)', async () => {
    const t = setup();

    await expect(t.confirm.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'CONFIRMADO',
    });

    expect(t.notifications).toHaveLength(1);
    expect(t.notifications[0]).toMatchObject({
      orderId: 5,
      status: 'PENDENTE',
      conteudo: {
        itens: [
          {
            produto: 'Camisa 1',
            time: 'Atlético-MG',
            modelo: 'Torcedor · Manga curta',
            tamanho: 'G',
            quantidade: 1,
          },
        ],
      },
    });
    expect(t.send).not.toHaveBeenCalled();
  });

  it.each([
    ['não pago', { ...PAID, paid: false }, {}],
    ['valor divergente', { ...PAID, amount: 1 }, {}],
    [
      'pago em pedido cancelado',
      PAID,
      { status: OrderStatus.CANCELED as OrderStatus },
    ],
  ])('%s não gera notificação', async (_nome, check, order) => {
    const t = setup({ check, order });

    await t.confirm.verify(NOTICE, 'webhook');

    expect(t.notifications).toHaveLength(0);
  });

  it('pedido somente de pronta entrega não gera notificação', async () => {
    const t = setup({ itens: [fakeItem(1, PRONTA_ENTREGA)] });

    await t.confirm.verify(NOTICE, 'webhook');

    expect(t.pay.order.status).toBe(OrderStatus.PAID);
    expect(t.notifications).toHaveLength(0);
  });

  it('pedido misto inclui apenas os itens sob encomenda', async () => {
    const t = setup({
      itens: [
        fakeItem(1, PRONTA_ENTREGA, { quantidade: 3 }),
        fakeItem(2, SOB_ENCOMENDA, { quantidade: 2 }),
      ],
    });

    await t.confirm.verify(NOTICE, 'webhook');
    await t.sender.run();

    expect(itemsOf(t.notifications[0].conteudo)).toEqual([
      expect.objectContaining({ produto: 'Camisa 2', quantidade: 2 }),
    ]);

    const enviado = t.send.mock.calls[0][0].text;

    expect(enviado).toContain('Produto: Camisa 2 |');
    expect(enviado).toContain('Quantidade: 2');
    expect(enviado).not.toContain('Camisa 1');
  });

  it('confirmação repetida não duplica (webhook, retorno e registro direto)', async () => {
    const t = setup();

    await t.confirm.verify(NOTICE, 'webhook');
    await t.confirm.verify(NOTICE, 'webhook');
    await t.confirm.verify(NOTICE, 'retorno');
    await t.confirm.verify(NOTICE, 'reverificacao');
    // Mesmo que o ponto de registro rode de novo, o índice único segura
    t.pay.payment.status = PaymentStatus.PENDING;
    t.pay.order.status = OrderStatus.WAITING_PAYMENT;
    await t.confirm.verify(NOTICE, 'webhook');

    expect(t.notifications).toHaveLength(1);
  });

  it('erro ao registrar o aviso não interfere no pagamento', async () => {
    const t = setup();
    t.client.orderNotification.createMany.mockRejectedValueOnce(
      Object.assign(new Error('tabela ausente'), { code: 'P2021' }),
    );

    await expect(t.confirm.verify(NOTICE, 'webhook')).resolves.toMatchObject({
      resultado: 'CONFIRMADO',
    });

    expect(t.pay.payment.status).toBe(PaymentStatus.PAID);
    expect(t.pay.order.status).toBe(OrderStatus.PAID);
    expect(t.sql).toEqual([
      'SAVEPOINT aviso_encomenda',
      "SET LOCAL statement_timeout = '2s'",
      'ROLLBACK TO SAVEPOINT aviso_encomenda',
    ]);
  });

  it('o registro tem tempo limitado e devolve o limite normal ao terminar', async () => {
    const t = setup();

    await t.confirm.verify(NOTICE, 'webhook');

    expect(t.notifications).toHaveLength(1);
    expect(t.sql).toEqual([
      'SAVEPOINT aviso_encomenda',
      "SET LOCAL statement_timeout = '2s'",
      'SET LOCAL statement_timeout TO DEFAULT',
    ]);
  });

  it('desligado (padrão): confirma o pagamento sem tocar nas tabelas de aviso', async () => {
    const t = setup({ config: { ativo: false } });

    await t.confirm.verify(NOTICE, 'webhook');

    expect(t.pay.order.status).toBe(OrderStatus.PAID);
    expect(t.sql).toEqual([]);
    expect(t.client.orderItem.findMany).not.toHaveBeenCalled();
    expect(t.notifications).toHaveLength(0);
  });
});

describe('Envio', () => {
  async function pago(options: Parameters<typeof setup>[0] = {}) {
    const t = setup(options);

    await t.confirm.verify(NOTICE, 'webhook');

    return t;
  }

  it('pagamento confirmado: um e-mail, e não envia de novo', async () => {
    const t = await pago();

    await t.sender.run();
    await t.sender.run(depois(600));

    expect(t.send).toHaveBeenCalledTimes(1);
    expect(t.send.mock.calls[0][0]).toMatchObject({
      subject: 'Nova encomenda paga — pedido PZM-20261230-A1B2',
    });
    expect(t.notifications[0]).toMatchObject({ status: 'ENVIADO', erro: null });
    expect(t.notifications[0].enviadoEm).not.toBeNull();
    expect(t.attempts).toEqual([
      expect.objectContaining({ origem: 'AUTOMATICA', resultado: 'ENVIADO' }),
    ]);
  });

  it('duas execuções ao mesmo tempo enviam uma vez só', async () => {
    const t = await pago();

    await Promise.all([t.sender.run(), t.sender.run()]);

    expect(t.send).toHaveBeenCalledTimes(1);
    expect(t.attempts).toHaveLength(1);
  });

  it.each(['TEMPORARIA', 'DEFINITIVA', 'INCERTO'] as const)(
    'falha no e-mail (%s) não altera o pagamento nem o pedido',
    async (resultado) => {
      const t = await pago();
      t.send.mockResolvedValue(falha(resultado));

      await t.sender.run();

      expect(t.notifications[0].status).not.toBe('ENVIADO');
      expect(t.pay.payment.status).toBe(PaymentStatus.PAID);
      expect(t.pay.order.status).toBe(OrderStatus.PAID);
    },
  );

  it('falha definitiva: para e guarda o motivo', async () => {
    const t = await pago();
    t.send.mockResolvedValue(falha('DEFINITIVA'));

    await t.sender.run();
    await t.sender.run(depois(600));

    expect(t.send).toHaveBeenCalledTimes(1);
    expect(t.notifications[0]).toMatchObject({
      status: 'FALHA',
      erroCodigo: 'SMTP_TESTE',
      proximaTentativaEm: null,
    });
    expect(t.attempts[0].resultado).toBe('FALHA_DEFINITIVA');
  });

  it('falha temporária: repete 5 vezes com espera crescente e então encerra em falha', async () => {
    const t = await pago();
    t.send.mockResolvedValue(falha('TEMPORARIA'));

    let agora = new Date();
    for (const espera of [1, 5, 15, 60, 360]) {
      await t.sender.run(agora);
      const envios = t.send.mock.calls.length;

      expect(t.notifications[0].status).toBe('PENDENTE');

      const proxima = t.notifications[0].proximaTentativaEm!;
      const minutos = (proxima.getTime() - Date.now()) / MINUTO;
      expect(minutos).toBeGreaterThan(espera - 0.1);
      expect(minutos).toBeLessThanOrEqual(espera);

      // Antes da hora não sai
      await t.sender.run(new Date(proxima.getTime() - 1));
      expect(t.send).toHaveBeenCalledTimes(envios);

      agora = proxima;
    }
    await t.sender.run(agora);
    await t.sender.run(depois(60 * 24));

    expect(t.send).toHaveBeenCalledTimes(6);
    expect(t.notifications[0].status).toBe('FALHA');
  });

  it('falha temporária seguida de sucesso: enviado', async () => {
    const t = await pago();
    t.send.mockResolvedValueOnce(falha('TEMPORARIA'));

    await t.sender.run();
    await t.sender.run(depois(2));

    expect(t.notifications[0]).toMatchObject({ status: 'ENVIADO', erro: null });
    expect(t.attempts.map((a) => a.resultado)).toEqual([
      'FALHA_TEMPORARIA',
      'ENVIADO',
    ]);
  });

  it('resultado incerto: nunca repete sozinho', async () => {
    const t = await pago();
    t.send.mockResolvedValue(falha('INCERTO'));

    await t.sender.run();
    await t.sender.run(depois(60 * 24 * 30));

    expect(t.send).toHaveBeenCalledTimes(1);
    expect(t.notifications[0].status).toBe('INCERTO');
    expect(t.attempts[0].resultado).toBe('INCERTO');
  });

  it('processo reiniciado no meio do envio: vira incerto, sem reenvio', async () => {
    const t = await pago();
    // Reservou e enviou, mas nunca gravou o resultado
    t.send.mockImplementationOnce(() => new Promise(() => {}));
    void t.sender.run();
    await new Promise((resolve) => setImmediate(resolve));
    expect(t.notifications[0].status).toBe('ENVIANDO');

    await t.sender.run(depois(14));
    expect(t.notifications[0].status).toBe('ENVIANDO');

    await t.sender.run(depois(16));
    expect(t.notifications[0]).toMatchObject({
      status: 'INCERTO',
      erroCodigo: 'PROCESSO_INTERROMPIDO',
    });
    expect(t.attempts[0].resultado).toBe('INCERTO');
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it('desligado: o agendador não consulta o banco nem envia', async () => {
    const t = setup({ config: { ativo: false } });

    await expect(t.scheduler.run()).resolves.toBe(false);
    await t.sender.run();

    expect(t.client.orderNotification.findMany).not.toHaveBeenCalled();
    expect(t.send).not.toHaveBeenCalled();
  });

  it('configuração incompleta: espera pendente, sem gastar tentativas', async () => {
    const t = await pago({ config: { email: null } });

    await t.sender.run();

    expect(t.notifications[0]).toMatchObject({
      status: 'PENDENTE',
      tentativas: 0,
    });
    expect(t.send).not.toHaveBeenCalled();
  });
});

describe('Reenvio manual', () => {
  async function com(resultado: PreorderMailResult) {
    const t = setup();
    await t.confirm.verify(NOTICE, 'webhook');
    t.send.mockResolvedValueOnce(resultado);
    await t.sender.run();

    return t;
  }

  it.each([
    ['falha', falha('DEFINITIVA')],
    ['incerto', falha('INCERTO')],
    ['já enviado', ENVIADO],
  ])('%s: registra quem pediu e envia uma vez', async (_nome, anterior) => {
    const t = await com(anterior);

    const resposta = await t.resend.execute(ADMIN, 5);

    expect(resposta.aviso).toMatchObject({
      status: 'PENDENTE',
      podeReenviar: false,
    });
    expect(resposta.aviso?.tentativas.at(-1)).toMatchObject({
      origem: 'MANUAL',
      usuario: ADMIN.email,
      resultado: 'AGUARDANDO',
    });

    await t.sender.run(depois(1));
    await t.sender.run(depois(600));

    expect(t.send).toHaveBeenCalledTimes(2);
    expect(t.notifications[0].status).toBe('ENVIADO');
    expect(t.attempts).toHaveLength(2);
    expect(t.attempts[1]).toMatchObject({
      origem: 'MANUAL',
      usuario: ADMIN.email,
      resultado: 'ENVIADO',
    });
  });

  it('dois cliques geram um só reenvio (409 no segundo)', async () => {
    const t = await com(falha('DEFINITIVA'));

    await t.resend.execute(ADMIN, 5);
    await expect(t.resend.execute(ADMIN, 5)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await t.sender.run(depois(1));

    expect(t.send).toHaveBeenCalledTimes(2);
  });

  it('ainda na fila: 409; pedido sem aviso: 404; desligado: 503', async () => {
    const t = setup();
    await t.confirm.verify(NOTICE, 'webhook');

    await expect(t.resend.execute(ADMIN, 5)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(t.resend.execute(ADMIN, 6)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      setup({ config: { ativo: false } }).resend.execute(ADMIN, 5),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('o painel não recebe a senha nem o endereço completo', async () => {
    const t = await com(falha('DEFINITIVA'));
    const texto = JSON.stringify(await t.find.execute(5));

    expect(texto).toContain('a•••@teste.invalid');
    expect(texto).not.toContain('admin@teste.invalid');
    expect(texto).not.toContain('senha-ficticia-secreta');
  });
});
