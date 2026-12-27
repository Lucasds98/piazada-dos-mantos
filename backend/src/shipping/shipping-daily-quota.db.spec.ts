import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

import type { PrismaService } from '../prisma/prisma.service';

import { GoogleRoutesDistanceResolver } from './providers/google-routes-distance.resolver';
import type { OrigemConsulta } from './route-distance.resolver';
import { ShippingDailyQuota } from './services/shipping-daily-quota.service';

/**
 * Concorrência REAL do contador diário, em um PostgreSQL descartável. O Google
 * é sempre simulado (fetch falso).
 *
 *   SHIPPING_QUOTA_DB_TESTS=1 DATABASE_URL=...  npx jest shipping-daily-quota.db
 *
 * A suíte apaga a tabela do contador: só roda em banco local cujo nome contém
 * "cota" (nunca nos bancos de desenvolvimento, teste ou produção).
 */
const describeDb =
  process.env.SHIPPING_QUOTA_DB_TESTS === '1' ? describe : describe.skip;

const meioDia = (dia: string) => new Date(`${dia}T20:00:00Z`);

describeDb('ShippingDailyQuota (PostgreSQL real)', () => {
  const url = new URL(process.env.DATABASE_URL ?? 'postgresql://x/x');
  const abertas: PrismaService[] = [];
  let instancias: PrismaService[];
  let fetchFn: jest.Mock<Promise<Response>, [string, RequestInit?]>;

  const conectar = (datasourceUrl = url.href) => {
    const prisma = new PrismaClient({ datasourceUrl }) as PrismaService;

    abertas.push(prisma);

    return prisma;
  };

  /** Uma consulta completa, como em produção: reserva real, Google falso. */
  const consultar = (
    prisma: PrismaService,
    origem: OrigemConsulta,
    agora = meioDia('2030-01-10'),
  ) => {
    const quota = new ShippingDailyQuota(prisma);

    return new GoogleRoutesDistanceResolver(
      {
        apiKey: 'ficticia',
        relogio: { data: () => agora.getTime(), decorrido: () => 0 },
      },
      (consulta) => quota.reservar(consulta, agora),
      fetchFn,
    ).distanceMeters({ endereco: 'a' }, { endereco: 'b' }, origem);
  };

  /** Dispara tudo junto, alternando entre as instâncias. */
  const simultaneas = async (origens: OrigemConsulta[], agora?: Date) => {
    const resultados = await Promise.allSettled(
      origens.map((origem, i) =>
        consultar(instancias[i % instancias.length], origem, agora),
      ),
    );
    const aprovadas = (origem: OrigemConsulta) =>
      resultados.filter(
        (r, i) => r.status === 'fulfilled' && origens[i] === origem,
      ).length;
    const recusas = resultados.flatMap((r) =>
      r.status === 'rejected' ? [(r.reason as { status?: number }).status] : [],
    );

    return {
      cotacoes: aprovadas('cotacao'),
      pedidos: aprovadas('pedido'),
      recusadas429: recusas.filter((status) => status === 429).length,
      outrosErros: recusas.filter((status) => status !== 429).length,
    };
  };

  const repetir = (n: number, origem: OrigemConsulta) =>
    Array.from({ length: n }, () => origem);

  const contador = async (dia = '2030-01-10') => {
    const [linha] = await instancias[0].$queryRaw<
      { cotacoes: number; pedidos: number }[]
    >`SELECT "cotacoes", "pedidos" FROM "shipping_route_usage" WHERE "dia" = ${dia}::text::date`;

    return linha ?? null;
  };

  /** Deixa o dia com um consumo já feito. */
  const jaConsumido = (cotacoes: number, pedidos: number) =>
    instancias[0].$executeRaw`
      INSERT INTO "shipping_route_usage" ("dia", "cotacoes", "pedidos", "updatedAt")
      VALUES ('2030-01-10', ${cotacoes}::int, ${pedidos}::int, now())`;

  beforeAll(async () => {
    if (
      !['127.0.0.1', 'localhost'].includes(url.hostname) ||
      ['', '5432', '5433', '5434'].includes(url.port) ||
      !url.pathname.includes('cota')
    ) {
      throw new Error('Banco recusado: use um PostgreSQL local descartável.');
    }

    // Conexões independentes, como duas instâncias da API
    instancias = [conectar(), conectar()];
    await Promise.all(instancias.map((prisma) => prisma.$connect()));
  });

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    fetchFn = jest.fn<Promise<Response>, [string, RequestInit?]>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ routes: [{ distanceMeters: 4000 }] })),
      ),
    );
    await instancias[0].$executeRaw`DELETE FROM "shipping_route_usage"`;
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => Promise.all(abertas.map((prisma) => prisma.$disconnect())));

  describe('em sequência', () => {
    it('25 pedidos passam; o 26º é recusado sem chamar o Google', async () => {
      for (let i = 0; i < 25; i++) await consultar(instancias[i % 2], 'pedido');

      await expect(consultar(instancias[0], 'pedido')).rejects.toMatchObject({
        status: 429,
        response: { code: 'COTA_DIARIA_FRETE' },
      });
      expect(fetchFn).toHaveBeenCalledTimes(25);
      expect(await contador()).toEqual({ cotacoes: 0, pedidos: 25 });
    });

    it('20 cotações passam, a 21ª não; 5 pedidos ainda passam, o 6º não', async () => {
      for (let i = 0; i < 20; i++) await consultar(instancias[0], 'cotacao');
      await expect(consultar(instancias[0], 'cotacao')).rejects.toMatchObject({
        status: 429,
      });

      for (let i = 0; i < 5; i++) await consultar(instancias[1], 'pedido');
      await expect(consultar(instancias[1], 'pedido')).rejects.toMatchObject({
        status: 429,
      });

      expect(fetchFn).toHaveBeenCalledTimes(25);
      expect(await contador()).toEqual({ cotacoes: 20, pedidos: 5 });
    });
  });

  describe('simultâneas, em duas conexões independentes', () => {
    it('100 pedidos: exatamente 25', async () => {
      const resultado = await simultaneas(repetir(100, 'pedido'));

      expect(resultado).toEqual({
        cotacoes: 0,
        pedidos: 25,
        recusadas429: 75,
        outrosErros: 0,
      });
      expect(fetchFn).toHaveBeenCalledTimes(25);
      expect(await contador()).toEqual({ cotacoes: 0, pedidos: 25 });
    });

    it('60 cotações: exatamente 20', async () => {
      const resultado = await simultaneas(repetir(60, 'cotacao'));

      expect(resultado).toEqual({
        cotacoes: 20,
        pedidos: 0,
        recusadas429: 40,
        outrosErros: 0,
      });
      expect(fetchFn).toHaveBeenCalledTimes(20);
      expect(await contador()).toEqual({ cotacoes: 20, pedidos: 0 });
    });

    it('50 cotações e 50 pedidos misturados: exatamente 25 no total', async () => {
      const resultado = await simultaneas(
        repetir(100, 'pedido').map((origem, i) => (i % 2 ? origem : 'cotacao')),
      );

      expect(resultado.cotacoes + resultado.pedidos).toBe(25);
      expect(resultado.cotacoes).toBeLessThanOrEqual(20);
      expect(resultado.pedidos).toBeGreaterThanOrEqual(5);
      expect(resultado.outrosErros).toBe(0);
      expect(fetchFn).toHaveBeenCalledTimes(25);
      expect(await contador()).toEqual({
        cotacoes: resultado.cotacoes,
        pedidos: resultado.pedidos,
      });
    });

    it.each([
      [0, 20, 0],
      [10, 10, 0],
      [20, 0, 0],
      [3, 14, 3],
      [0, 15, 5],
    ])(
      'com %d cotações e %d pedidos já feitos, só %d de 30 cotações passam; a reserva sobra para 5 pedidos',
      async (cotacoes, pedidos, livres) => {
        await jaConsumido(cotacoes, pedidos);

        expect(await simultaneas(repetir(30, 'cotacao'))).toMatchObject({
          cotacoes: livres,
          outrosErros: 0,
        });
        expect(await simultaneas(repetir(30, 'pedido'))).toMatchObject({
          pedidos: 5,
          outrosErros: 0,
        });
        expect(await contador()).toEqual({
          cotacoes: cotacoes + livres,
          pedidos: pedidos + 5,
        });
      },
    );

    it('disputa pela primeira linha do dia, em 20 dias seguidos: nada se perde', async () => {
      for (let dia = 1; dia <= 20; dia++) {
        const data = `2030-03-${String(dia).padStart(2, '0')}`;

        expect(
          await simultaneas(
            ['cotacao', 'pedido', 'cotacao', 'pedido', 'cotacao', 'pedido'],
            meioDia(data),
          ),
        ).toEqual({ cotacoes: 3, pedidos: 3, recusadas429: 0, outrosErros: 0 });
        expect(await contador(data)).toEqual({ cotacoes: 3, pedidos: 3 });
      }
    });

    it('linha travada por outra transação: esperam e respeitam o valor novo', async () => {
      await jaConsumido(0, 20);

      let disputa: ReturnType<typeof simultaneas> | undefined;
      await instancias[0].$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "shipping_route_usage" SET "pedidos" = 23`;
        disputa = simultaneas(repetir(15, 'pedido'));
        await new Promise((resolve) => setTimeout(resolve, 500));
        expect(fetchFn).not.toHaveBeenCalled();
      });

      // Viram 20 antes da trava, mas só há 2 vagas depois dela
      expect(await disputa).toMatchObject({ pedidos: 2, outrosErros: 0 });
      expect(await contador()).toEqual({ cotacoes: 0, pedidos: 25 });
    });
  });

  it('reinício da aplicação: a contagem continua', async () => {
    const antes = conectar();
    for (let i = 0; i < 12; i++) await consultar(antes, 'cotacao');
    await antes.$disconnect();

    const depois = conectar();
    const passaram = (
      await Promise.allSettled(
        repetir(30, 'pedido').map((origem) => consultar(depois, origem)),
      )
    ).filter((r) => r.status === 'fulfilled');

    expect(passaram).toHaveLength(13);
    expect(await contador()).toEqual({ cotacoes: 12, pedidos: 13 });
  });

  describe('falhas', () => {
    it.each<[string, () => Promise<Response>]>([
      ['timeout', () => Promise.reject(new DOMException('t', 'TimeoutError'))],
      ['erro 500', () => Promise.resolve(new Response('{}', { status: 500 }))],
      ['sem rota', () => Promise.resolve(new Response('{}'))],
    ])(
      'Google com %s: 503 e a consulta não volta',
      async (_caso, responder) => {
        fetchFn.mockImplementation(responder);

        for (let i = 0; i < 25; i++) {
          await expect(
            consultar(instancias[0], 'pedido'),
          ).rejects.toMatchObject({
            status: 503,
          });
        }

        await expect(consultar(instancias[0], 'pedido')).rejects.toMatchObject({
          status: 429,
        });
        expect(fetchFn).toHaveBeenCalledTimes(25);
      },
    );

    it('banco inacessível: 503, nenhuma chamada', async () => {
      const semBanco = conectar('postgresql://x:x@127.0.0.1:1/cota');

      await expect(consultar(semBanco, 'pedido')).rejects.toMatchObject({
        status: 503,
      });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('tabela ausente (migration não aplicada): 503, nenhuma chamada', async () => {
      const outroSchema = new URL(url);
      outroSchema.searchParams.set('schema', 'sem_tabela');

      await expect(
        consultar(conectar(outroSchema.href), 'pedido'),
      ).rejects.toMatchObject({ status: 503 });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('banco lento (linha travada além do prazo): 503, nada chamado nem contado', async () => {
      await jaConsumido(0, 1);

      await instancias[0].$transaction(
        async (tx) => {
          await tx.$executeRaw`UPDATE "shipping_route_usage" SET "pedidos" = 2`;
          const inicio = Date.now();

          await expect(
            consultar(instancias[1], 'pedido'),
          ).rejects.toMatchObject({ status: 503 });
          expect(Date.now() - inicio).toBeLessThan(5000);
        },
        { timeout: 15_000 },
      );

      expect(fetchFn).not.toHaveBeenCalled();
      expect(await contador()).toEqual({ cotacoes: 0, pedidos: 2 });
    }, 20_000);

    it('o CHECK recusa passar dos limites mesmo por fora do código', async () => {
      await jaConsumido(20, 5);

      for (const sql of [
        'UPDATE "shipping_route_usage" SET "pedidos" = 6',
        'UPDATE "shipping_route_usage" SET "cotacoes" = 21, "pedidos" = 0',
        'UPDATE "shipping_route_usage" SET "pedidos" = -1',
      ]) {
        await expect(instancias[0].$executeRawUnsafe(sql)).rejects.toThrow(
          'shipping_route_usage_limites',
        );
      }
    });
  });

  describe('dia do Pacífico', () => {
    it.each([
      // Inverno (UTC−8), verão (UTC−7) e os dias de mudança de 2030
      ['2030-01-11T07:54:59Z', '2030-01-10'],
      ['2030-01-11T07:55:00Z', null],
      ['2030-01-11T08:00:59Z', null],
      ['2030-01-11T08:01:00Z', '2030-01-11'],
      ['2030-07-11T06:54:59Z', '2030-07-10'],
      ['2030-07-11T06:55:00Z', null],
      ['2030-07-11T07:01:00Z', '2030-07-11'],
      ['2030-03-10T08:01:00Z', '2030-03-10'],
      ['2030-03-11T06:55:00Z', null],
      ['2030-03-11T07:01:00Z', '2030-03-11'],
      ['2030-11-03T07:01:00Z', '2030-11-03'],
      ['2030-11-04T06:55:00Z', '2030-11-03'],
      ['2030-11-04T07:55:00Z', null],
      ['2030-11-04T08:01:00Z', '2030-11-04'],
    ])('%s → %s', async (iso, dia) => {
      const reserva = new ShippingDailyQuota(instancias[0]).reservar(
        'pedido',
        new Date(iso),
      );

      if (dia) {
        await reserva;
        expect(await contador(dia)).toEqual({ cotacoes: 0, pedidos: 1 });
      } else {
        await expect(reserva).rejects.toMatchObject({
          status: 429,
          response: { code: 'PAUSA_COTA_FRETE' },
        });
        const [{ total }] = await instancias[0].$queryRaw<{ total: number }[]>`
          SELECT count(*)::int AS total FROM "shipping_route_usage"`;
        expect(total).toBe(0);
      }
    });

    it('dia esgotado não afeta o dia seguinte', async () => {
      await jaConsumido(20, 5);
      await consultar(instancias[0], 'cotacao', meioDia('2030-01-11'));

      expect(await contador('2030-01-11')).toEqual({ cotacoes: 1, pedidos: 0 });
    });

    it('sem hora informada usa o relógio do banco', async () => {
      const erro: unknown = await new ShippingDailyQuota(instancias[0])
        .reservar('pedido')
        .catch((e: unknown) => e);
      const [{ hoje }] = await instancias[0].$queryRaw<{ hoje: string }[]>`
        SELECT to_char(now() AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM-DD') AS hoje`;

      // Só na pausa real da virada (6 minutos por dia) a reserva é recusada
      if (erro) expect(erro).toMatchObject({ status: 429 });
      else expect(await contador(hoje)).toEqual({ cotacoes: 0, pedidos: 1 });
    });
  });
});
