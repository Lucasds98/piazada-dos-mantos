import {
  OrderNotification,
  OrderNotificationAttempt,
  Prisma,
  ProductAvailability,
} from '@prisma/client';

import { OrderNotificationConfig } from './order-notification.config';

/** Valores fictícios (somente testes). */
export const TEST_CONFIG: OrderNotificationConfig = {
  ativo: true,
  email: {
    destino: 'admin@teste.invalid',
    from: 'loja@teste.invalid',
    host: '127.0.0.1',
    port: 1,
    secure: false,
    user: 'usuario-ficticio',
    pass: 'senha-ficticia-secreta',
    conexaoMs: 1000,
    respostaMs: 1000,
  },
};

export const fakeItem = (
  id: number,
  modoVenda: ProductAvailability,
  extra: Record<string, unknown> = {},
) => ({
  id,
  orderId: 5,
  modoVenda,
  nomeProduto: `Camisa ${id}`,
  variante: 'Torcedor · Manga curta',
  tamanho: 'G',
  quantidade: 1,
  Product: { team: { nome: 'Atlético-MG' } },
  variant: { product: { team: { nome: 'Atlético-MG' } } },
  ...extra,
});

type Row = Record<string, unknown>;

const time = (value: unknown) =>
  value instanceof Date ? value.getTime() : value;

/** Subconjunto dos filtros do Prisma usado pelos avisos. */
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, filter]) => {
    if (key === 'OR') return (filter as Row[]).some((w) => matches(row, w));

    const value = time(row[key]);

    if (!filter || typeof filter !== 'object' || filter instanceof Date) {
      return value === time(filter);
    }

    // Como no SQL: comparação com nulo nunca é verdadeira
    return Object.entries(filter).every(([op, raw]) => {
      const expected = time(raw);

      if (op === 'in') return (raw as unknown[]).includes(value);
      if (op === 'not') return value !== expected;
      if (value === null || value === undefined) return false;
      if (op === 'lt') return (value as number) < (expected as number);
      if (op === 'lte') return (value as number) <= (expected as number);

      throw new Error(`Filtro não simulado: ${op}`);
    });
  });
}

function table<T extends { id: number }>(rows: T[], defaults: () => object) {
  const patch = (row: T, data: Row) => {
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;

      (row as Row)[key] =
        value && typeof value === 'object' && 'increment' in value
          ? ((row as Row)[key] as number) + (value.increment as number)
          : value;
    }

    return row;
  };
  const insert = (data: Row) => {
    const row = {
      id: rows.length + 1,
      createdAt: new Date(),
      ...defaults(),
      ...data,
    } as unknown as T;

    rows.push(row);

    return row;
  };
  const find = ({ where, orderBy }: { where: Row; orderBy?: Row }) => {
    const found = rows.filter((row) => matches(row, where));

    return orderBy?.id === 'desc' ? found.reverse() : found;
  };

  return {
    insert,
    find,
    api: {
      findMany: jest.fn((args: { where: Row; orderBy?: Row; take?: number }) =>
        Promise.resolve(find(args).slice(0, args.take)),
      ),
      findFirst: jest.fn((args: { where: Row; orderBy?: Row }) =>
        Promise.resolve(find(args)[0] ?? null),
      ),
      findUnique: jest.fn((args: { where: Row }) =>
        Promise.resolve(find(args)[0] ?? null),
      ),
      create: jest.fn(({ data }: { data: Row }) =>
        Promise.resolve(insert(data)),
      ),
      update: jest.fn(({ where, data }: { where: Row; data: Row }) =>
        Promise.resolve(patch(find({ where })[0], data)),
      ),
      updateMany: jest.fn(({ where, data }: { where: Row; data: Row }) => {
        const found = find({ where });

        found.forEach((row) => patch(row, data));

        return Promise.resolve({ count: found.length });
      }),
    },
  };
}

/** Banco em memória com as tabelas dos avisos (somente testes). */
export function createNotificationDb(itens: ReturnType<typeof fakeItem>[]) {
  const notifications: OrderNotification[] = [];
  const attempts: OrderNotificationAttempt[] = [];
  const sql: string[] = [];

  const notification = table(notifications, () => ({
    status: 'PENDENTE',
    tentativas: 0,
    proximaTentativaEm: null,
    reservadoEm: null,
    enviadoEm: null,
    erroCodigo: null,
    erro: null,
  }));
  const attempt = table(attempts, () => ({
    usuario: null,
    erroCodigo: null,
    erro: null,
    finalizadaEm: null,
  }));

  const client = {
    orderItem: {
      findMany: jest.fn(({ where }: { where: Row }) =>
        Promise.resolve(itens.filter((item) => matches(item, where))),
      ),
    },
    orderNotification: {
      ...notification.api,
      findUniqueOrThrow: jest.fn(({ where }: { where: Row }) =>
        Promise.resolve({
          ...notification.find({ where })[0],
          order: {
            codigo: 'PZM-20261230-A1B2',
            // 23h30 do dia 30 em São Paulo
            pagamento: { pagoEm: new Date('2026-12-31T02:30:00Z') },
          },
        }),
      ),
      // Índice único (orderId) + skipDuplicates
      createMany: jest.fn(({ data }: { data: Row[] }) => {
        const novos = data.filter(
          ({ orderId }) =>
            notification.find({ where: { orderId } }).length === 0,
        );

        novos.forEach((row) => notification.insert(row));

        return Promise.resolve({ count: novos.length });
      }),
    },
    orderNotificationAttempt: attempt.api,
    order: {
      findUnique: jest.fn(() =>
        Promise.resolve({
          avisoEncomenda: notifications[0]
            ? {
                ...notifications[0],
                registros: attempts.filter(
                  (a) => a.notificationId === notifications[0].id,
                ),
              }
            : null,
        }),
      ),
    },
    $executeRaw: jest.fn((strings: TemplateStringsArray) => {
      sql.push(strings.join('?'));

      return Promise.resolve(0);
    }),
    $transaction: jest.fn(
      (
        arg: Promise<unknown>[] | ((tx: unknown) => Promise<unknown>),
      ): Promise<unknown> =>
        Array.isArray(arg) ? Promise.all(arg) : arg(client),
    ),
  };

  return { client, notifications, attempts, sql };
}

export const asTx = (client: unknown) => client as Prisma.TransactionClient;
