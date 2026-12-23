import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { SISTEMA_EXPIRACAO } from '../../order/order-payment-deadline';
import { OrderCancellationService } from '../../order/services/order-cancellation.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfirmPaymentService } from './confirm-payment.service';
import {
  ALERTA_EXPIRADO_SEM_CONFIRMACAO,
  ExpireOrdersService,
  LOCK_EXPIRACAO,
} from './expire-orders.service';

const H = 60 * 60 * 1000;
const CRIADO = new Date('2026-12-20T13:00:00.000Z'); // 10:00 Brasília
const PRAZO = new Date('2026-12-20T15:00:00.000Z'); // 12:00 Brasília
const NSU = '7d1c4a3e-1111-4c8a-9a39-000000000001';
const at = (ms: number) => new Date(PRAZO.getTime() + ms);

type Snapshot = {
  id: number;
  codigo: string;
  status: OrderStatus;
  expiraEm: Date | null;
  createdAt: Date;
  pagamento: {
    id: number;
    metodo: PaymentMethod;
    status: PaymentStatus;
    transactionId: string | null;
    gatewayOrderNsu: string | null;
    linkValidoAte: Date | null;
    payload: Prisma.JsonValue | null;
  } | null;
};

function snapshot(
  overrides: Partial<Snapshot> = {},
  pagamento: Partial<NonNullable<Snapshot['pagamento']>> = {},
): Snapshot {
  return {
    id: 5,
    codigo: 'PZM-20261220-AAAA',
    status: OrderStatus.PENDING,
    expiraEm: PRAZO,
    createdAt: CRIADO,
    pagamento: {
      id: 7,
      metodo: PaymentMethod.PIX,
      status: PaymentStatus.PENDING,
      transactionId: null,
      gatewayOrderNsu: null,
      linkValidoAte: null,
      payload: null,
      ...pagamento,
    },
    ...overrides,
  };
}

const comAviso = (transactionNsu = 'tx-1', slug = 'slug-1') => ({
  avisos: [{ transactionNsu, slug, recebidoEm: '2026-12-20T14:50:00.000Z' }],
});

function setup(initial: Snapshot, { travaObtida = true } = {}) {
  const state = { pedido: structuredClone(initial) };
  const clone = () => structuredClone(state.pedido);

  const tx = {
    $queryRaw: jest.fn(() => Promise.resolve([{ obtida: travaObtida }])),
    order: { findUniqueOrThrow: jest.fn(() => Promise.resolve(clone())) },
  };

  const prisma = {
    order: {
      findUnique: jest.fn(() => Promise.resolve(clone())),
      findMany: jest.fn(() => Promise.resolve([{ id: state.pedido.id }])),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };

  const cancellation = {
    lockOrder: jest.fn(() => Promise.resolve(true)),
    cancel: jest.fn(() => {
      state.pedido.status = OrderStatus.CANCELED;
      return Promise.resolve();
    }),
  };

  const confirmPayment = {
    verify: jest.fn(() =>
      Promise.resolve({ resultado: 'NAO_CONFIRMADO', orderId: 5 }),
    ),
    registerAlert: jest.fn(() => Promise.resolve()),
  };

  const service = new ExpireOrdersService(
    prisma as unknown as PrismaService,
    confirmPayment as unknown as ConfirmPaymentService,
    cancellation as unknown as OrderCancellationService,
  );

  return { state, tx, prisma, cancellation, confirmPayment, service };
}

describe('ExpireOrdersService', () => {
  beforeEach(() => {
    for (const level of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
    }
  });

  afterEach(() => jest.restoreAllMocks());

  it('PENDING vencido sem avisos: expira com motivo, autor, data e texto do histórico', async () => {
    const { service, cancellation, tx } = setup(snapshot());
    const agora = at(60 * 1000);

    await expect(service.expireIfOverdue(5, agora)).resolves.toBe('EXPIRADO');

    expect(cancellation.lockOrder).toHaveBeenCalledWith(tx, 5);
    expect(cancellation.cancel).toHaveBeenCalledWith(tx, {
      orderId: 5,
      codigo: 'PZM-20261220-AAAA',
      motivo: CancellationReason.EXPIRACAO,
      autor: SISTEMA_EXPIRACAO,
      em: agora,
      descricao:
        'Pedido expirado automaticamente: o prazo de pagamento por Pix ' +
        '(2 horas) terminou em 20/12/2026 12:00 (horário de Brasília) sem ' +
        'pagamento confirmado. Estoque devolvido.',
      observacaoEstoque: 'Expiração automática — pedido PZM-20261220-AAAA.',
    });
  });

  it('cartão: texto com o prazo de 24 horas', async () => {
    const { service, cancellation } = setup(
      snapshot(
        { expiraEm: new Date(CRIADO.getTime() + 24 * H) },
        { metodo: PaymentMethod.CREDIT_CARD },
      ),
    );

    await service.expireIfOverdue(5, new Date(CRIADO.getTime() + 25 * H));

    expect(cancellation.cancel).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        descricao: expect.stringContaining('por cartão (24 horas)') as string,
      }),
    );
  });

  it('dentro do prazo: não expira', async () => {
    const { service, cancellation } = setup(snapshot());

    await expect(service.expireIfOverdue(5, at(-1000))).resolves.toBe(
      'NO_PRAZO',
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it('com link: espera os 30 minutos de carência após a validade do link', async () => {
    const pedido = snapshot(
      { status: OrderStatus.WAITING_PAYMENT },
      { gatewayOrderNsu: NSU, linkValidoAte: PRAZO },
    );
    const { service, cancellation } = setup(pedido);

    await expect(service.expireIfOverdue(5, at(29 * 60 * 1000))).resolves.toBe(
      'NO_PRAZO',
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();

    await expect(service.expireIfOverdue(5, at(30 * 60 * 1000))).resolves.toBe(
      'EXPIRADO',
    );
  });

  it.each([
    ['PAID', OrderStatus.PAID, PaymentStatus.PAID],
    ['em preparação', OrderStatus.PROCESSING, PaymentStatus.PAID],
    ['cancelado', OrderStatus.CANCELED, PaymentStatus.PENDING],
  ])('pedido %s nunca expira', async (_caso, status, pagamento) => {
    const { service, cancellation } = setup(
      snapshot({ status }, { status: pagamento }),
    );

    await expect(service.expireIfOverdue(5, at(48 * H))).resolves.toBe(
      'IGNORADO',
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  describe('avisos de pagamento pendentes', () => {
    const waiting = (payload: Prisma.JsonValue) =>
      snapshot(
        { status: OrderStatus.WAITING_PAYMENT },
        { gatewayOrderNsu: NSU, linkValidoAte: PRAZO, payload },
      );

    it('confere no payment_check antes de expirar; pago → não expira', async () => {
      const { service, cancellation, confirmPayment } = setup(
        waiting(comAviso()),
      );
      confirmPayment.verify.mockResolvedValue({
        resultado: 'CONFIRMADO',
        orderId: 5,
      });

      await expect(service.expireIfOverdue(5, at(H))).resolves.toBe('PAGO');

      expect(confirmPayment.verify).toHaveBeenCalledWith(
        { orderNsu: NSU, transactionNsu: 'tx-1', slug: 'slug-1' },
        'reverificacao',
      );
      expect(cancellation.cancel).not.toHaveBeenCalled();
    });

    it('não confirmado → expira normalmente, sem alerta', async () => {
      const { service, cancellation, confirmPayment } = setup(
        waiting(comAviso()),
      );

      await expect(service.expireIfOverdue(5, at(H))).resolves.toBe('EXPIRADO');
      expect(cancellation.cancel).toHaveBeenCalled();
      expect(confirmPayment.registerAlert).not.toHaveBeenCalled();
    });

    it('InfinitePay indisponível: adia até 24 h além do vencimento', async () => {
      const { service, cancellation, confirmPayment } = setup(
        waiting(comAviso()),
      );
      confirmPayment.verify.mockRejectedValue(
        new ServiceUnavailableException(),
      );

      // vencimento = prazo + 30 min; limite = vencimento + 24 h
      await expect(
        service.expireIfOverdue(5, at(30 * 60 * 1000 + 24 * H - 1000)),
      ).resolves.toBe('ADIADO');
      expect(cancellation.cancel).not.toHaveBeenCalled();
    });

    it('depois do limite de adiamento: expira e gera alerta administrativo', async () => {
      const { service, cancellation, confirmPayment, tx } = setup(
        waiting(comAviso()),
      );
      confirmPayment.verify.mockRejectedValue(
        new ServiceUnavailableException(),
      );

      await expect(
        service.expireIfOverdue(5, at(30 * 60 * 1000 + 24 * H)),
      ).resolves.toBe('EXPIRADO');

      expect(cancellation.cancel).toHaveBeenCalled();
      expect(confirmPayment.registerAlert).toHaveBeenCalledWith(
        tx,
        5,
        ALERTA_EXPIRADO_SEM_CONFIRMACAO,
        expect.stringContaining('estorno manualmente') as string,
      );
    });

    it('resposta definitiva (4xx) não conta como indisponibilidade', async () => {
      const { service, confirmPayment } = setup(waiting(comAviso()));
      confirmPayment.verify.mockRejectedValue(new BadRequestException());

      await expect(service.expireIfOverdue(5, at(H))).resolves.toBe('EXPIRADO');
      expect(confirmPayment.registerAlert).not.toHaveBeenCalled();
    });

    it('aviso que chega durante a conferência: não expira nesta rodada', async () => {
      const { service, state, cancellation, confirmPayment } = setup(
        waiting(comAviso()),
      );
      confirmPayment.verify.mockImplementation(() => {
        // Webhook novo registrado enquanto conferíamos o primeiro aviso
        state.pedido.pagamento!.payload = {
          avisos: [
            ...comAviso().avisos,
            { transactionNsu: 'tx-2', slug: 'slug-2', recebidoEm: 'x' },
          ],
        };
        return Promise.resolve({ resultado: 'NAO_CONFIRMADO', orderId: 5 });
      });

      await expect(service.expireIfOverdue(5, at(H))).resolves.toBe('ADIADO');
      expect(cancellation.cancel).not.toHaveBeenCalled();
    });

    it('pagamento confirmado por outra via enquanto conferíamos: não expira', async () => {
      const { service, state, cancellation, confirmPayment } = setup(
        waiting(comAviso()),
      );
      confirmPayment.verify.mockImplementation(() => {
        state.pedido.status = OrderStatus.PAID;
        state.pedido.pagamento!.status = PaymentStatus.PAID;
        return Promise.resolve({ resultado: 'NAO_CONFIRMADO', orderId: 5 });
      });

      await expect(service.expireIfOverdue(5, at(H))).resolves.toBe('IGNORADO');
      expect(cancellation.cancel).not.toHaveBeenCalled();
    });

    it('a transação já confirmada não é consultada de novo', async () => {
      const { service, confirmPayment } = setup(
        snapshot(
          {},
          {
            gatewayOrderNsu: NSU,
            status: PaymentStatus.PAID,
            transactionId: 'tx-1',
            payload: comAviso(),
          },
        ),
      );

      const check = await service.checkPendingNotices(
        (await service.findSnapshot(5))!.pagamento,
      );

      expect(check).toEqual({
        pago: false,
        indisponivel: false,
        verificados: ['tx-1:slug-1'],
      });
      expect(confirmPayment.verify).not.toHaveBeenCalled();
    });
  });

  describe('execução agendada', () => {
    it('trava do PostgreSQL ocupada (outra instância): não processa nada', async () => {
      const { service, prisma, tx } = setup(snapshot(), { travaObtida: false });

      await expect(service.runScheduled(() => at(H))).resolves.toBeNull();

      const [sql] = tx.$queryRaw.mock.calls[0] as unknown as [
        { sql: string; values: unknown[] },
      ];
      expect(sql.sql).toContain('pg_try_advisory_xact_lock');
      expect(sql.values).toEqual([
        LOCK_EXPIRACAO.classe,
        LOCK_EXPIRACAO.objeto,
      ]);
      expect(prisma.order.findMany).not.toHaveBeenCalled();
    });

    it('com a trava: busca vencidos em lote e conta os resultados', async () => {
      const { service, prisma } = setup(snapshot());

      await expect(service.runScheduled(() => at(H))).resolves.toMatchObject({
        EXPIRADO: 1,
      });
      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: { in: ['PENDING', 'WAITING_PAYMENT'] },
            OR: [{ expiraEm: null }, { expiraEm: { lte: at(H) } }],
          },
          take: 50,
        }),
      );
    });

    it('falha em um pedido não interrompe os demais', async () => {
      const { service, prisma, cancellation } = setup(snapshot());
      prisma.order.findMany.mockResolvedValue([{ id: 5 }, { id: 5 }]);
      cancellation.cancel.mockRejectedValueOnce(new Error('falha'));

      await expect(service.runScheduled(() => at(H))).resolves.toMatchObject({
        IGNORADO: 1,
        EXPIRADO: 1,
      });
    });

    it('erro geral não derruba quem chamou', async () => {
      const { service, prisma } = setup(snapshot());
      (prisma.$transaction as jest.Mock).mockRejectedValue(
        new Error('banco fora'),
      );

      await expect(service.runScheduled()).resolves.toBeNull();
    });
  });

  it('antes de criar pedido: só os vencidos do próprio cliente', async () => {
    const { service, prisma } = setup(snapshot());
    const agora = at(H);

    await service.expireOverdueForUser(10, agora);

    expect(prisma.order.findMany).toHaveBeenCalledWith({
      where: {
        usuarioId: 10,
        status: { in: ['PENDING', 'WAITING_PAYMENT'] },
        OR: [{ expiraEm: null }, { expiraEm: { lte: agora } }],
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
  });
});
