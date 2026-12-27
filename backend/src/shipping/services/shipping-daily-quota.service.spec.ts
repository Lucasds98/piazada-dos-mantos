import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HttpException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { ConsultaNaoRealizadaException } from '../route-distance.resolver';
import {
  COTA_DIARIA_COTACOES,
  COTA_DIARIA_TOTAL,
  COTA_EM_PAUSA,
  COTA_ESGOTADA,
  COTA_INDISPONIVEL,
  ShippingDailyQuota,
  emPausaDaVirada,
} from './shipping-daily-quota.service';

/**
 * Sem banco: cobre o que o serviço faz com cada resposta. A soma atômica e a
 * concorrência são do PostgreSQL e só um banco real as comprova.
 */
describe('ShippingDailyQuota (banco simulado)', () => {
  let queryRaw: jest.Mock<Promise<unknown>, [Prisma.Sql]>;
  let executeRaw: jest.Mock;
  let transaction: jest.Mock;
  let logs: jest.SpyInstance[];
  let quota: ShippingDailyQuota;

  beforeEach(() => {
    logs = (['warn', 'error'] as const).map((nivel) =>
      jest.spyOn(Logger.prototype, nivel).mockImplementation(),
    );
    queryRaw = jest.fn<Promise<unknown>, [Prisma.Sql]>(() =>
      Promise.resolve([{ reservado: true, pausa: false }]),
    );
    executeRaw = jest.fn(() => Promise.resolve(0));
    transaction = jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({ $executeRaw: executeRaw, $queryRaw: queryRaw }),
    );
    quota = new ShippingDailyQuota({ $transaction: transaction } as never);
  });

  afterEach(() => logs.forEach((log) => log.mockRestore()));

  const erroDe = async (origem: 'cotacao' | 'pedido' = 'cotacao') => {
    const erro: unknown = await quota.reservar(origem).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ConsultaNaoRealizadaException);

    return erro as HttpException;
  };

  it('os limites: 25 no total, 5 reservadas para pedidos', () => {
    expect(COTA_DIARIA_TOTAL).toBe(25);
    expect(COTA_DIARIA_TOTAL - COTA_DIARIA_COTACOES).toBe(5);
  });

  it('o CHECK da migration usa os mesmos limites do código', () => {
    const sql = readFileSync(
      join(
        __dirname,
        '../../../prisma/migrations/20261227120000_shipping_route_usage/migration.sql',
      ),
      'utf8',
    );

    expect(sql).toContain(`"cotacoes" BETWEEN 0 AND ${COTA_DIARIA_COTACOES}\n`);
    expect(sql).toContain(`"cotacoes" + "pedidos" <= ${COTA_DIARIA_TOTAL}\n`);
  });

  it.each([
    ['cotacao', [1, 0, COTA_DIARIA_COTACOES]],
    ['pedido', [0, 1, COTA_DIARIA_TOTAL]],
  ] as const)(
    '%s: soma 1 no próprio contador, com o próprio teto',
    async (origem, numeros) => {
      await expect(quota.reservar(origem)).resolves.toBeUndefined();

      const [{ values, sql }] = queryRaw.mock.calls[0];

      expect(values.filter((v) => typeof v === 'number')).toEqual(numeros);
      expect(values).toContain('America/Los_Angeles');
      // Sem hora informada: vale o relógio do banco
      expect(values[0]).toBeNull();
      expect(sql).toContain('clock_timestamp()');
      expect(sql).toContain('ON CONFLICT ("dia") DO UPDATE');
    },
  );

  it('transação própria, com prazo, e uma única tentativa', async () => {
    await quota.reservar('cotacao');

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 2000,
      timeout: 3000,
      isolationLevel: 'ReadCommitted',
    });
    expect(executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      queryRaw.mock.invocationCallOrder[0],
    );
  });

  it.each(['cotacao', 'pedido'] as const)(
    'cota esgotada (%s) → 429 com a mensagem própria',
    async (origem) => {
      queryRaw.mockResolvedValue([{ reservado: false, pausa: false }]);

      expect((await erroDe(origem)).getResponse()).toEqual({
        statusCode: 429,
        code: 'COTA_DIARIA_FRETE',
        message: COTA_ESGOTADA[origem],
      });
    },
  );

  it('pausa da virada → 429 com a mensagem da pausa', async () => {
    queryRaw.mockResolvedValue([{ reservado: false, pausa: true }]);

    expect((await erroDe()).getResponse()).toMatchObject({
      statusCode: 429,
      code: 'PAUSA_COTA_FRETE',
      message: COTA_EM_PAUSA,
    });
  });

  it.each<[string, unknown]>([
    ['nenhuma linha', []],
    ['resposta vazia', undefined],
    ['reservado nulo', [{ reservado: null, pausa: false }]],
    ['reservado como texto', [{ reservado: 'true', pausa: false }]],
    ['reservado como número', [{ reservado: 1, pausa: false }]],
  ])('resposta inesperada (%s) nunca libera → 503', async (_caso, linhas) => {
    queryRaw.mockResolvedValue(linhas);

    const erro = await erroDe();

    expect(erro.getStatus()).toBe(503);
    expect(erro.message).toBe(COTA_INDISPONIVEL);
  });

  it('erro do banco → 503, sem repetir e sem detalhes no log', async () => {
    transaction.mockRejectedValue(
      Object.assign(new Error('postgresql://usuario:senha@host'), {
        code: 'P2024',
      }),
    );

    expect((await erroDe('pedido')).getStatus()).toBe(503);
    expect(transaction).toHaveBeenCalledTimes(1);

    const log = JSON.stringify(logs.map((spy) => spy.mock.calls as unknown));
    expect(log).toContain('P2024');
    expect(log).not.toContain('senha');
  });

  it('falha só na gravação (COMMIT) também não libera', async () => {
    transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => {
        await fn({ $executeRaw: executeRaw, $queryRaw: queryRaw });
        throw new Error('commit');
      },
    );

    expect((await erroDe()).getStatus()).toBe(503);
  });
});

describe('emPausaDaVirada (23:55 às 00:01 do Pacífico)', () => {
  it.each([
    // Inverno (UTC−8)
    ['2026-01-15T07:54:59Z', false],
    ['2026-01-15T07:55:00Z', true],
    ['2026-01-15T08:00:59Z', true],
    ['2026-01-15T08:01:00Z', false],
    // Verão (UTC−7)
    ['2026-07-15T06:54:59Z', false],
    ['2026-07-15T06:55:00Z', true],
    ['2026-07-15T07:00:59Z', true],
    ['2026-07-15T07:01:00Z', false],
    // 08/03/2026: o dia começa em UTC−8 e termina em UTC−7
    ['2026-03-08T07:55:00Z', true],
    ['2026-03-08T08:01:00Z', false],
    ['2026-03-09T06:55:00Z', true],
    ['2026-03-09T07:55:00Z', false],
    // 01/11/2026: o dia começa em UTC−7 e termina em UTC−8
    ['2026-11-01T06:55:00Z', true],
    ['2026-11-02T06:55:00Z', false],
    ['2026-11-02T07:55:00Z', true],
    ['2026-11-02T08:01:00Z', false],
    // Meia-noite de outros fusos não conta
    ['2026-07-15T00:00:00Z', false],
    ['2026-07-15T03:00:00Z', false],
  ])('%s → %s', (iso, esperado) => {
    expect(emPausaDaVirada(Date.parse(iso))).toBe(esperado);
  });
});
