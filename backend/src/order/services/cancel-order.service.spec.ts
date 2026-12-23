import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { ExpireOrdersService } from '../../payment/services/expire-orders.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CANCELAMENTO_CONCORRENTE,
  CancelOrderService,
  PAGAMENTO_EM_VERIFICACAO,
} from './cancel-order.service';
import { OrderCancellationService } from './order-cancellation.service';

// O mapper não é o alvo aqui
jest.mock('../order.mapper', () => ({
  ORDER_INCLUDE: {},
  OrderMapper: { toResponse: jest.fn(() => ({ id: 5, status: 'CANCELED' })) },
}));

const CLIENTE = { id: 10, email: 'cliente@teste.invalid' };

type Estado = {
  usuarioId: number;
  status: OrderStatus;
  pagamento: { status: PaymentStatus; payload: Prisma.JsonValue | null };
};

function setup(inicial: Partial<Estado> = {}) {
  const state: Estado = {
    usuarioId: CLIENTE.id,
    status: OrderStatus.WAITING_PAYMENT,
    pagamento: { status: PaymentStatus.PENDING, payload: null },
    ...inicial,
  };

  const tx = {
    order: {
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ codigo: 'PZM-1', ...structuredClone(state) }),
      ),
    },
  };

  const prisma = {
    order: {
      findFirst: jest.fn(({ where }: { where: { usuarioId: number } }) =>
        Promise.resolve(where.usuarioId === state.usuarioId ? { id: 5 } : null),
      ),
      findUniqueOrThrow: jest.fn(() => Promise.resolve({ id: 5 })),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };

  const cancellation = {
    lockOrder: jest.fn(() => Promise.resolve(true)),
    cancel: jest.fn(() => Promise.resolve()),
  };

  const expireOrders = {
    findSnapshot: jest.fn(() =>
      Promise.resolve({
        id: 5,
        status: state.status,
        pagamento: { ...state.pagamento, id: 7, gatewayOrderNsu: 'nsu' },
      }),
    ),
    checkPendingNotices: jest.fn(() =>
      Promise.resolve({
        pago: false,
        indisponivel: false,
        verificados: [] as string[],
      }),
    ),
  };

  const service = new CancelOrderService(
    prisma as unknown as PrismaService,
    cancellation as unknown as OrderCancellationService,
    expireOrders as unknown as ExpireOrdersService,
  );

  return { state, tx, prisma, cancellation, expireOrders, service };
}

const codigoDo = async (promise: Promise<unknown>) => {
  const erro = await promise.catch((e: unknown) => e);

  expect(erro).toBeInstanceOf(ConflictException);

  return ((erro as ConflictException).getResponse() as { code: string }).code;
};

describe('CancelOrderService (cliente)', () => {
  it.each([OrderStatus.PENDING, OrderStatus.WAITING_PAYMENT])(
    '%s: cancela com o mesmo serviço seguro (trava + devolução única), motivo CLIENTE',
    async (status) => {
      const { service, cancellation, tx } = setup({ status });

      await expect(service.execute(CLIENTE, 5)).resolves.toEqual({
        id: 5,
        status: 'CANCELED',
      });

      expect(cancellation.lockOrder).toHaveBeenCalledWith(tx, 5);
      expect(cancellation.cancel).toHaveBeenCalledWith(tx, {
        orderId: 5,
        codigo: 'PZM-1',
        motivo: CancellationReason.CLIENTE,
        autor: CLIENTE.email,
        em: expect.any(Date) as Date,
        descricao: expect.stringMatching(
          /^Pedido cancelado pelo cliente em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(horário de Brasília\), antes do pagamento\. Estoque devolvido\.$/,
        ) as string,
        observacaoEstoque: 'Cancelamento pelo cliente — pedido PZM-1.',
      });
    },
  );

  it('pedido de outra conta → 404 sem tocar em nada', async () => {
    const { service, cancellation, expireOrders } = setup({ usuarioId: 99 });

    await expect(service.execute(CLIENTE, 5)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(expireOrders.findSnapshot).not.toHaveBeenCalled();
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it.each([
    [OrderStatus.PAID, PaymentStatus.PAID, 'PEDIDO_JA_PAGO'],
    [OrderStatus.PROCESSING, PaymentStatus.PAID, 'PEDIDO_JA_PAGO'],
    [OrderStatus.SHIPPED, PaymentStatus.PAID, 'PEDIDO_JA_PAGO'],
    [OrderStatus.DELIVERED, PaymentStatus.PAID, 'PEDIDO_JA_PAGO'],
    [OrderStatus.CANCELED, PaymentStatus.PENDING, 'PEDIDO_JA_CANCELADO'],
  ])('%s → 409 %s', async (status, pagamento, code) => {
    const { service, cancellation } = setup({
      status,
      pagamento: { status: pagamento, payload: null },
    });

    await expect(codigoDo(service.execute(CLIENTE, 5))).resolves.toBe(code);
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it('aviso de pagamento confirmado na conferência → 409 PEDIDO_JA_PAGO', async () => {
    const { service, cancellation, expireOrders } = setup();
    expireOrders.checkPendingNotices.mockResolvedValue({
      pago: true,
      indisponivel: false,
      verificados: ['tx:slug'],
    });

    await expect(codigoDo(service.execute(CLIENTE, 5))).resolves.toBe(
      'PEDIDO_JA_PAGO',
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it('InfinitePay indisponível com aviso pendente → 409 PAGAMENTO_EM_VERIFICACAO', async () => {
    const { service, cancellation, expireOrders } = setup();
    expireOrders.checkPendingNotices.mockResolvedValue({
      pago: false,
      indisponivel: true,
      verificados: ['tx:slug'],
    });

    await expect(service.execute(CLIENTE, 5)).rejects.toThrow(
      PAGAMENTO_EM_VERIFICACAO,
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it('pagamento confirmado ao mesmo tempo (visto com o pedido travado) → 409, sem cancelar', async () => {
    const { service, state, cancellation, expireOrders } = setup();
    expireOrders.checkPendingNotices.mockImplementation(() => {
      state.status = OrderStatus.PAID;
      state.pagamento.status = PaymentStatus.PAID;
      return Promise.resolve({
        pago: false,
        indisponivel: false,
        verificados: [],
      });
    });

    await expect(codigoDo(service.execute(CLIENTE, 5))).resolves.toBe(
      'PEDIDO_JA_PAGO',
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it('aviso de pagamento novo chegando durante a conferência → 409, sem cancelar', async () => {
    const { service, state, cancellation, expireOrders } = setup();
    expireOrders.checkPendingNotices.mockImplementation(() => {
      state.pagamento.payload = {
        avisos: [{ transactionNsu: 'tx-9', slug: 's-9', recebidoEm: 'x' }],
      };
      return Promise.resolve({
        pago: false,
        indisponivel: false,
        verificados: [],
      });
    });

    await expect(codigoDo(service.execute(CLIENTE, 5))).resolves.toBe(
      'PAGAMENTO_EM_VERIFICACAO',
    );
    expect(cancellation.cancel).not.toHaveBeenCalled();
  });

  it('deadlock → 409 CANCELAMENTO_CONCORRENTE (não 500)', async () => {
    const { service, prisma } = setup();
    (prisma.$transaction as jest.Mock).mockRejectedValue(
      new Prisma.PrismaClientUnknownRequestError(
        'PostgresError { code: "40P01", message: "deadlock detected" }',
        { clientVersion: 'teste' },
      ),
    );

    await expect(service.execute(CLIENTE, 5)).rejects.toThrow(
      CANCELAMENTO_CONCORRENTE,
    );
  });
});
