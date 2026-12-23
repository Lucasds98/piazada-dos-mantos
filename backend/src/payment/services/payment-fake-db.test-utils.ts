import {
  CancellationReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

/**
 * Banco em memória (somente testes) com o subconjunto do Prisma usado pelos
 * services de pagamento. Um pedido e seu pagamento por instância.
 */
export interface FakeOrder {
  id: number;
  usuarioId: number;
  codigo: string;
  status: OrderStatus;
  frete: Prisma.Decimal;
  desconto: Prisma.Decimal;
  total: Prisma.Decimal;
  createdAt: Date;
  expiraEm: Date | null;
  canceladoEm: Date | null;
  motivoCancelamento: CancellationReason | null;
  itens: {
    id: number;
    nomeProduto: string;
    variante: string;
    tamanho: string;
    quantidade: number;
    precoUnitario: Prisma.Decimal;
  }[];
}

export interface FakePayment {
  id: number;
  orderId: number;
  metodo: PaymentMethod;
  status: PaymentStatus;
  valor: Prisma.Decimal;
  transactionId: string | null;
  gateway: string | null;
  gatewayOrderNsu: string | null;
  checkoutUrl: string | null;
  gatewaySlug: string | null;
  comprovanteUrl: string | null;
  linkValidoAte: Date | null;
  pagoEm: Date | null;
  payload: Prisma.JsonValue | null;
}

export interface FakeHistory {
  orderId: number;
  status: OrderStatus;
  descricao: string;
  usuario: string | null;
}

type Where = Record<string, unknown>;

const matches = (row: object, where: Where) =>
  Object.entries(where).every(
    ([key, value]) => (row as Record<string, unknown>)[key] === value,
  );

export function createFakeDb(
  overrides: {
    order?: Partial<FakeOrder>;
    payment?: Partial<FakePayment>;
  } = {},
) {
  const order: FakeOrder = {
    id: 5,
    usuarioId: 10,
    codigo: 'PZM-20261219-AAAA',
    status: OrderStatus.PENDING,
    frete: new Prisma.Decimal('25.90'),
    desconto: new Prisma.Decimal(0),
    total: new Prisma.Decimal('195.89'),
    // Dentro do prazo por padrão (Pix: 2 h a partir da criação)
    createdAt: new Date(Date.now() - 10 * 60 * 1000),
    expiraEm: new Date(Date.now() + 110 * 60 * 1000),
    canceladoEm: null,
    motivoCancelamento: null,
    itens: [
      {
        id: 1,
        nomeProduto: 'Camisa Athletico',
        variante: 'Home 2025',
        tamanho: 'M',
        quantidade: 1,
        precoUnitario: new Prisma.Decimal('169.99'),
      },
    ],
    ...overrides.order,
  };

  const payment: FakePayment = {
    id: 7,
    orderId: order.id,
    metodo: PaymentMethod.PIX,
    status: PaymentStatus.PENDING,
    valor: order.total,
    transactionId: null,
    gateway: null,
    gatewayOrderNsu: null,
    checkoutUrl: null,
    gatewaySlug: null,
    comprovanteUrl: null,
    linkValidoAte: null,
    pagoEm: null,
    payload: null,
    ...overrides.payment,
  };

  const historico: FakeHistory[] = [];
  const locks: number[] = [];

  const withPayment = () => ({ ...order, pagamento: { ...payment } });

  const db = {
    order,
    payment,
    historico,
    locks,
    order_: {
      findFirst: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(matches(order, where) ? withPayment() : null),
      ),
      findUniqueOrThrow: jest.fn(() => Promise.resolve(withPayment())),
      update: jest.fn(({ data }: { data: Partial<FakeOrder> }) => {
        Object.assign(order, data);

        return Promise.resolve({ ...order });
      }),
      updateMany: jest.fn(
        ({ where, data }: { where: Where; data: Partial<FakeOrder> }) => {
          if (!matches(order, where)) return Promise.resolve({ count: 0 });

          Object.assign(order, data);

          return Promise.resolve({ count: 1 });
        },
      ),
    },
    payment_: {
      findUnique: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(matches(payment, where) ? { ...payment } : null),
      ),
      findUniqueOrThrow: jest.fn(() => Promise.resolve({ ...payment })),
      update: jest.fn(({ data }: { data: Partial<FakePayment> }) => {
        Object.assign(payment, data);

        return Promise.resolve({ ...payment });
      }),
      updateMany: jest.fn(
        ({ where, data }: { where: Where; data: Partial<FakePayment> }) => {
          if (!matches(payment, where)) return Promise.resolve({ count: 0 });

          Object.assign(payment, data);

          return Promise.resolve({ count: 1 });
        },
      ),
    },
  };

  const base = {
    order: db.order_,
    payment: db.payment_,
    orderHistory: {
      create: jest.fn(({ data }: { data: FakeHistory }) => {
        historico.push(data);

        return Promise.resolve(data);
      }),
    },
    $queryRaw: jest.fn(() => {
      locks.push(order.id);

      return Promise.resolve([{ id: order.id }]);
    }),
  };

  // Transação = o próprio cliente (as operações já são síncronas em memória)
  const withTransaction = Object.assign(base, {
    $transaction: jest.fn((fn: (tx: typeof base) => Promise<unknown>) =>
      fn(base),
    ),
  });

  return { db, client: withTransaction };
}
