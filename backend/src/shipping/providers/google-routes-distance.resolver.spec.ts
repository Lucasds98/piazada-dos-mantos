import { Logger, ServiceUnavailableException } from '@nestjs/common';

import {
  GOOGLE_ROUTES_URL,
  GoogleRoutesDistanceResolver,
  ROTA_INDISPONIVEL,
} from './google-routes-distance.resolver';

const CHAVE = 'chave-ficticia-de-teste';
const ORIGEM = { endereco: 'Rua de Teste, 1, Curitiba/PR' };
const DESTINO = { latitude: -25.43, longitude: -49.27 };

const resposta = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

/** Nenhum teste chama o Google: o fetch é sempre simulado. */
describe('GoogleRoutesDistanceResolver (fetch simulado)', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => warn.mockRestore());

  const resolver = (fetchFn: jest.Mock, apiKey: string | undefined = CHAVE) =>
    new GoogleRoutesDistanceResolver({ apiKey, timeoutMs: 1000 }, fetchFn);

  it('rota de moto (TWO_WHEELER), sem trânsito, pedindo só a distância; chave no cabeçalho', async () => {
    const fetchFn = jest.fn(() =>
      resposta({ routes: [{ distanceMeters: 4321 }] }),
    );

    await expect(
      resolver(fetchFn).distanceMeters(ORIGEM, DESTINO),
    ).resolves.toBe(4321);

    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(GOOGLE_ROUTES_URL);
    expect(url).not.toContain(CHAVE);
    expect(init.method).toBe('POST');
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
        new GoogleRoutesDistanceResolver({ apiKey }, fetchFn).distanceMeters(
          ORIGEM,
          DESTINO,
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(fetchFn).not.toHaveBeenCalled();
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
        resolver(fetchFn).distanceMeters(ORIGEM, DESTINO),
      ).rejects.toThrow(new ServiceUnavailableException(ROTA_INDISPONIVEL));
      // Não tenta de novo com outro modo de transporte
      expect(fetchFn).toHaveBeenCalledTimes(1);

      // O log não leva a chave nem o endereço
      const log = JSON.stringify(warn.mock.calls);
      expect(log).not.toContain(CHAVE);
      expect(log).not.toContain(ORIGEM.endereco);
    },
  );
});
