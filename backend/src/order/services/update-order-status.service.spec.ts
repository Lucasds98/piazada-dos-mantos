import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  Prisma,
  StockMovementType,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  CONCORRENCIA_STATUS,
  UpdateOrderStatusService,
} from './update-order-status.service';
import { OrderCancellationService } from './order-cancellation.service';

const ADMIN = { email: 'admin@teste.invalid' };
const CODIGO = 'PZM-20261217-TEST';

type Tx = ReturnType<typeof makeTx>;
type Venda = { stockId: number; quantidade: number; variantSizeId?: number };

/** Transação simulada: guarda o que foi gravado para conferência. */
interface TxOptions {
  status?: OrderStatus;
  existe?: boolean;
  vendas?: Venda[];
  jaDevolvido?: number;
  estoques?: Record<number, number>;
}

function makeTx({
  status = OrderStatus.PENDING,
  existe = true,
  vendas = [],
  jaDevolvido = 0,
  estoques = {},
}: TxOptions = {}) {
  const estoque = { ...estoques };

  const tx = {
    $queryRaw: jest.fn((sql: { sql: string; values: unknown[] }) => {
      if (sql.sql.includes('"orders"')) {
        return Promise.resolve(existe ? [{ id: 1 }] : []);
      }

      const stockId = Number(sql.values?.[0]);

      return Promise.resolve(
        stockId in estoque
          ? [{ id: stockId, quantidade: estoque[stockId] }]
          : [],
      );
    }),
    order: {
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ status, codigo: CODIGO, id: 1 }),
      ),
      update: jest.fn(() => Promise.resolve({})),
    },
    stockMovement: {
      count: jest.fn(() => Promise.resolve(jaDevolvido)),
      // variantSizeId padrão = stockId (ordem igual nas duas chaves)
      findMany: jest.fn(() =>
        Promise.resolve(
          vendas.map(({ variantSizeId, ...venda }) => ({
            ...venda,
            stock: { variantSizeId: variantSizeId ?? venda.stockId },
          })),
        ),
      ),
      create: jest.fn(() => Promise.resolve({})),
    },
    stock: {
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: number };
          data: { quantidade: number };
        }) => {
          estoque[where.id] = data.quantidade;
          return Promise.resolve({});
        },
      ),
    },
    orderHistory: {
      create: jest.fn(() => Promise.resolve({})),
    },
    payment: {
      update: jest.fn(),
    },
    estoque,
  };

  return tx;
}

function serviceWith(tx: Tx) {
  const prisma = {
    $transaction: jest.fn((fn: (t: Tx) => unknown) => fn(tx)),
  };

  return {
    service: new UpdateOrderStatusService(
      prisma as unknown as PrismaService,
      new OrderCancellationService(),
    ),
    prisma,
  };
}

// O mapper não é o alvo aqui
jest.mock('../order.mapper', () => ({
  ORDER_INCLUDE: {},
  OrderMapper: { toResponse: jest.fn(() => ({ ok: true })) },
}));

describe('UpdateOrderStatusService — pagamento nunca é marcado manualmente', () => {
  it('"Pago" → 409 antes de abrir a transação (nada é gravado)', async () => {
    const tx = makeTx();
    const { service, prisma } = serviceWith(tx);

    await expect(
      service.execute(ADMIN, 1, {
        status: OrderStatus.PAID,
        observacao: 'Pix conferido',
      }),
    ).rejects.toThrow(
      new ConflictException(
        'O status "Pago" é definido somente pela confirmação do pagamento.',
      ),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.payment.update).not.toHaveBeenCalled();
  });

  it('nenhuma transição altera o pagamento', async () => {
    const tx = makeTx();
    const { service } = serviceWith(tx);

    await service.execute(ADMIN, 1, { status: OrderStatus.WAITING_PAYMENT });

    expect(tx.payment.update).not.toHaveBeenCalled();
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: OrderStatus.WAITING_PAYMENT },
    });
  });
});

describe('UpdateOrderStatusService — cancelamento', () => {
  it('sem motivo → 400 (nada é gravado)', async () => {
    const tx = makeTx();
    const { service, prisma } = serviceWith(tx);

    await expect(
      service.execute(ADMIN, 1, { status: OrderStatus.CANCELED }),
    ).rejects.toThrow(
      new BadRequestException('Informe o motivo do cancelamento.'),
    );
    await expect(
      service.execute(ADMIN, 1, {
        status: OrderStatus.CANCELED,
        observacao: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('devolve exatamente o que a venda baixou (somado por estoque)', async () => {
    const tx = makeTx({
      vendas: [
        { stockId: 7, quantidade: -2 },
        { stockId: 9, quantidade: -1 },
        { stockId: 7, quantidade: -1 },
      ],
      estoques: { 7: 4, 9: 0 },
    });
    const { service } = serviceWith(tx);

    await service.execute(ADMIN, 1, {
      status: OrderStatus.CANCELED,
      observacao: 'Cliente desistiu.',
    });

    expect(tx.stockMovement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { referencia: CODIGO, tipo: StockMovementType.SALE },
      }),
    );
    expect(tx.estoque).toEqual({ 7: 7, 9: 1 });
    expect(tx.stockMovement.create).toHaveBeenCalledTimes(2);
    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: {
        stockId: 7,
        tipo: StockMovementType.CANCELED_ORDER,
        quantidade: 3,
        quantidadeAntes: 4,
        quantidadeDepois: 7,
        observacao: `Cancelamento — pedido ${CODIGO}.`,
        referencia: CODIGO,
        registradoPor: ADMIN.email,
      },
    });
    expect(tx.orderHistory.create).toHaveBeenCalledWith({
      data: {
        orderId: 1,
        status: OrderStatus.CANCELED,
        descricao:
          'Status alterado de "Pendente" para "Cancelado". Cliente desistiu.',
        usuario: ADMIN.email,
        createdAt: expect.any(Date) as Date,
      },
    });
    // Data e origem do cancelamento gravadas no pedido (mesma data do histórico)
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: {
        status: OrderStatus.CANCELED,
        canceladoEm: expect.any(Date) as Date,
        motivoCancelamento: CancellationReason.MANUAL,
      },
    });
    expect(tx.payment.update).not.toHaveBeenCalled();
  });

  it('trava os estoques em ordem crescente de tamanho (mesma ordem da venda)', async () => {
    // stockId e variantSizeId em ordens opostas: vale a do tamanho
    const tx = makeTx({
      vendas: [
        { stockId: 3, quantidade: -1, variantSizeId: 80 },
        { stockId: 9, quantidade: -1, variantSizeId: 20 },
        { stockId: 5, quantidade: -1, variantSizeId: 50 },
      ],
      estoques: { 3: 0, 9: 0, 5: 0 },
    });
    const { service } = serviceWith(tx);

    await service.execute(ADMIN, 1, {
      status: OrderStatus.CANCELED,
      observacao: 'Ordem das travas.',
    });

    const travados = tx.$queryRaw.mock.calls
      .map(([sql]) => sql)
      .filter((sql) => sql.sql.includes('"stocks"'))
      .map((sql) => Number(sql.values[0]));

    expect(travados).toEqual([9, 5, 3]);
    expect(tx.estoque).toEqual({ 3: 1, 9: 1, 5: 1 });
  });

  it('só sob encomenda (sem baixa): cancela sem mexer no estoque', async () => {
    const tx = makeTx({ vendas: [] });
    const { service } = serviceWith(tx);

    await service.execute(ADMIN, 1, {
      status: OrderStatus.CANCELED,
      observacao: 'Sem estoque no fornecedor.',
    });

    expect(tx.stock.update).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
    expect(tx.order.update).toHaveBeenCalled();
  });

  it('devolução já registrada para o pedido: não devolve de novo', async () => {
    const tx = makeTx({
      jaDevolvido: 1,
      vendas: [{ stockId: 7, quantidade: -2 }],
      estoques: { 7: 4 },
    });
    const { service } = serviceWith(tx);

    await service.execute(ADMIN, 1, {
      status: OrderStatus.CANCELED,
      observacao: 'Duplicado.',
    });

    expect(tx.stockMovement.findMany).not.toHaveBeenCalled();
    expect(tx.estoque).toEqual({ 7: 4 });
  });

  it('aguardando pagamento também pode ser cancelado', async () => {
    const tx = makeTx({ status: OrderStatus.WAITING_PAYMENT });
    const { service } = serviceWith(tx);

    await expect(
      service.execute(ADMIN, 1, {
        status: OrderStatus.CANCELED,
        observacao: 'Prazo de pagamento expirou.',
      }),
    ).resolves.toEqual({ ok: true });
  });

  it.each([
    OrderStatus.PAID,
    OrderStatus.PROCESSING,
    OrderStatus.SHIPPED,
    OrderStatus.DELIVERED,
    OrderStatus.CANCELED,
  ])('a partir de %s → 409; estoque intocado', async (status) => {
    const tx = makeTx({
      status,
      vendas: [{ stockId: 7, quantidade: -1 }],
      estoques: { 7: 1 },
    });
    const { service } = serviceWith(tx);

    await expect(
      service.execute(ADMIN, 1, {
        status: OrderStatus.CANCELED,
        observacao: 'Tentativa.',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(tx.stock.update).not.toHaveBeenCalled();
    expect(tx.orderHistory.create).not.toHaveBeenCalled();
  });
});

describe('UpdateOrderStatusService — conflito de concorrência', () => {
  const deadlockUpdate = () =>
    new Prisma.PrismaClientUnknownRequestError(
      'ConnectorError(QueryError(PostgresError { code: "40P01", message: "deadlock detected" }))',
      { clientVersion: 'teste' },
    );
  const deadlockRaw = () =>
    new Prisma.PrismaClientKnownRequestError('Raw query failed.', {
      code: 'P2010',
      clientVersion: 'teste',
      meta: { code: '40P01', message: 'ERROR: deadlock detected' },
    });

  it.each([
    ['update (erro desconhecido 40P01)', deadlockUpdate],
    ['FOR UPDATE (P2010 40P01)', deadlockRaw],
  ])('deadlock no %s → 409 em vez de 500', async (_caso, erro) => {
    const prisma = { $transaction: jest.fn(() => Promise.reject(erro())) };
    const service = new UpdateOrderStatusService(
      prisma as unknown as PrismaService,
      new OrderCancellationService(),
    );

    const resultado = service.execute(ADMIN, 1, {
      status: OrderStatus.CANCELED,
      observacao: 'Simultâneo.',
    });

    await expect(resultado).rejects.toBeInstanceOf(ConflictException);
    await expect(resultado).rejects.toThrow(CONCORRENCIA_STATUS);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('outros erros não são mascarados como conflito', async () => {
    const falha = new Error('falha qualquer');
    const prisma = { $transaction: jest.fn(() => Promise.reject(falha)) };
    const service = new UpdateOrderStatusService(
      prisma as unknown as PrismaService,
      new OrderCancellationService(),
    );

    await expect(
      service.execute(ADMIN, 1, {
        status: OrderStatus.CANCELED,
        observacao: 'x',
      }),
    ).rejects.toBe(falha);
  });
});

describe('UpdateOrderStatusService — demais regras', () => {
  it('pedido inexistente → 404', async () => {
    const { service } = serviceWith(makeTx({ existe: false }));

    await expect(
      service.execute(ADMIN, 99, { status: OrderStatus.WAITING_PAYMENT }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('mensagem do 409 lista só as opções do ADMIN (sem "Pago")', async () => {
    const { service } = serviceWith(makeTx());

    await expect(
      service.execute(ADMIN, 1, { status: OrderStatus.SHIPPED }),
    ).rejects.toThrow(
      new ConflictException(
        'Não é possível alterar o status de "Pendente" para "Enviado". ' +
          'Próximos status possíveis: Aguardando pagamento, Cancelado.',
      ),
    );
  });
});
