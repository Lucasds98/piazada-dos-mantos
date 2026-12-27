import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  HttpException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { ConsultaNaoRealizadaException } from '../route-distance.resolver';
import {
  GOOGLE_ROUTES_URL,
  GoogleRoutesDistanceResolver,
  ROTA_INDISPONIVEL,
} from './google-routes-distance.resolver';

const CHAVE = 'chave-ficticia-de-teste';
const ORIGEM = { endereco: 'Rua de Teste, 1, Curitiba/PR' };
const DESTINO = { latitude: -25.43, longitude: -49.27 };

/** Meio-dia no Pacífico: longe da pausa da virada, em qualquer hora do teste. */
const MEIO_DIA = Date.UTC(2026, 5, 10, 19);
const relogioFixo = { data: () => MEIO_DIA, decorrido: () => 0 };

const resposta = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

/** Nenhum teste chama o Google: o fetch é sempre simulado. */
describe('GoogleRoutesDistanceResolver (fetch simulado)', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  let reservar: jest.Mock<Promise<void>>;

  beforeEach(() => {
    reservar = jest.fn(() => Promise.resolve());
  });

  afterEach(() => warn.mockRestore());

  const resolver = (fetchFn: jest.Mock, relogio = relogioFixo) =>
    new GoogleRoutesDistanceResolver(
      { apiKey: CHAVE, timeoutMs: 1000, relogio },
      reservar,
      fetchFn,
    );

  it('rota de moto (TWO_WHEELER), sem trânsito, pedindo só a distância; chave no cabeçalho', async () => {
    const fetchFn = jest.fn(() =>
      resposta({ routes: [{ distanceMeters: 4321 }] }),
    );

    await expect(
      resolver(fetchFn).distanceMeters(ORIGEM, DESTINO, 'cotacao'),
    ).resolves.toBe(4321);

    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(GOOGLE_ROUTES_URL);
    expect(url).not.toContain(CHAVE);
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('error');
    expect(init.headers).toMatchObject({
      'X-Goog-Api-Key': CHAVE,
      'X-Goog-FieldMask': 'routes.distanceMeters',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      origin: { address: ORIGEM.endereco },
      destination: { location: { latLng: DESTINO } },
      travelMode: 'TWO_WHEELER',
      routingPreference: 'TRAFFIC_UNAWARE',
      languageCode: 'pt-BR',
      regionCode: 'BR',
    });
  });

  it.each([undefined, '', '   '])(
    'sem chave (%j) → 503 e nenhuma chamada',
    async (apiKey) => {
      const fetchFn = jest.fn();

      await expect(
        new GoogleRoutesDistanceResolver(
          { apiKey },
          reservar,
          fetchFn,
        ).distanceMeters(ORIGEM, DESTINO, 'cotacao'),
      ).rejects.toMatchObject({ status: 503, message: ROTA_INDISPONIVEL });
      expect(fetchFn).not.toHaveBeenCalled();
      // Nem gasta a cota da loja
      expect(reservar).not.toHaveBeenCalled();
    },
  );

  it.each<[string, () => Promise<Response>]>([
    ['chave recusada (403)', () => resposta({ error: {} }, 403)],
    ['cota esgotada (429)', () => resposta({}, 429)],
    ['erro do Google (500)', () => resposta({}, 500)],
    ['modo não aceito (400)', () => resposta({ error: {} }, 400)],
    ['sem rota de moto', () => resposta({})],
    ['lista de rotas vazia', () => resposta({ routes: [] })],
    ['rota sem distância', () => resposta({ routes: [{}] })],
    [
      'distância inválida',
      () => resposta({ routes: [{ distanceMeters: '10' }] }),
    ],
    ['resposta não JSON', () => Promise.resolve(new Response('<html>'))],
    ['rede', () => Promise.reject(new TypeError('fetch failed'))],
    [
      'timeout',
      () => Promise.reject(new DOMException('tempo', 'TimeoutError')),
    ],
  ])(
    '%s → 503 controlado, sem distância inventada',
    async (_caso, responder) => {
      const fetchFn = jest.fn(responder);

      await expect(
        resolver(fetchFn).distanceMeters(ORIGEM, DESTINO, 'cotacao'),
      ).rejects.toThrow(new ServiceUnavailableException(ROTA_INDISPONIVEL));
      // Não tenta de novo com outro modo de transporte, e a reserva fica gasta
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(reservar).toHaveBeenCalledTimes(1);

      // O log não leva a chave nem o endereço
      const log = JSON.stringify(warn.mock.calls);
      expect(log).not.toContain(CHAVE);
      expect(log).not.toContain(ORIGEM.endereco);
    },
  );

  it.each(['cotacao', 'pedido'] as const)(
    '%s: reserva primeiro, chama o Google depois',
    async (consulta) => {
      const fetchFn = jest.fn(() =>
        resposta({ routes: [{ distanceMeters: 1 }] }),
      );

      await resolver(fetchFn).distanceMeters(ORIGEM, DESTINO, consulta);

      expect(reservar).toHaveBeenCalledWith(consulta);
      expect(reservar.mock.invocationCallOrder[0]).toBeLessThan(
        fetchFn.mock.invocationCallOrder[0],
      );
    },
  );

  it.each([
    ['sem cota', new ConsultaNaoRealizadaException('sem cota', 429)],
    ['erro inesperado do contador', new Error('banco')],
  ])(
    'reserva recusada (%s): o erro sobe e nada é chamado',
    async (_c, erro) => {
      const fetchFn = jest.fn();
      reservar.mockRejectedValue(erro);

      await expect(
        resolver(fetchFn).distanceMeters(ORIGEM, DESTINO, 'pedido'),
      ).rejects.toBe(erro);
      expect(fetchFn).not.toHaveBeenCalled();
    },
  );

  it('reserva pendente: espera, não chama antes', async () => {
    const fetchFn = jest.fn(() =>
      resposta({ routes: [{ distanceMeters: 1 }] }),
    );
    let concluir = () => {};
    reservar.mockReturnValue(
      new Promise((resolve) => {
        concluir = resolve;
      }),
    );

    const consulta = resolver(fetchFn).distanceMeters(
      ORIGEM,
      DESTINO,
      'cotacao',
    );
    await new Promise((resolve) => setImmediate(resolve));
    expect(fetchFn).not.toHaveBeenCalled();

    concluir();
    await consulta;
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  // [data, decorrido] antes e depois da reserva
  it.each<[string, [number, number], [number, number], number]>([
    ['10 s exatos', [MEIO_DIA, 0], [MEIO_DIA + 10_000, 10_000], 1],
    ['parou 10,001 s (hora do dia)', [MEIO_DIA, 0], [MEIO_DIA + 10_001, 5], 0],
    ['parou 10,001 s (decorrido)', [MEIO_DIA, 0], [MEIO_DIA, 10_001], 0],
    ['relógio voltou', [MEIO_DIA, 0], [MEIO_DIA - 1, 5], 0],
    [
      'entrou na pausa da virada (23:54:59 → 23:55:00, verão)',
      [Date.UTC(2026, 5, 11, 6, 54, 59), 0],
      [Date.UTC(2026, 5, 11, 6, 55, 0), 1000],
      0,
    ],
  ])('entre a reserva e a chamada: %s', async (_c, antes, depois, chamadas) => {
    const fetchFn = jest.fn(() =>
      resposta({ routes: [{ distanceMeters: 1 }] }),
    );
    let atual = antes;
    reservar.mockImplementation(() => {
      atual = depois;
      return Promise.resolve();
    });

    const resultado = await resolver(fetchFn, {
      data: () => atual[0],
      decorrido: () => atual[1],
    })
      .distanceMeters(ORIGEM, DESTINO, 'pedido')
      .catch((e: unknown) => e);

    expect(fetchFn).toHaveBeenCalledTimes(chamadas);
    if (!chamadas) {
      expect(resultado).toBeInstanceOf(ConsultaNaoRealizadaException);
      expect((resultado as HttpException).getStatus()).toBe(503);
    }
  });

  it('o endereço do Google Routes só existe neste arquivo', () => {
    const src = join(__dirname, '..', '..');
    const arquivos = (readdirSync(src, { recursive: true }) as string[]).filter(
      (nome) =>
        nome.endsWith('.ts') &&
        !nome.endsWith('.spec.ts') &&
        /routes\.googleapis|GOOGLE_ROUTES_URL/.test(
          readFileSync(join(src, nome), 'utf8'),
        ),
    );

    expect(arquivos.map((nome) => nome.replace(/\\/g, '/'))).toEqual([
      'shipping/providers/google-routes-distance.resolver.ts',
    ]);
  });
});
