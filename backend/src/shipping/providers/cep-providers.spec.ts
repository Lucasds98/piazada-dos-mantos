import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { CepLocation } from '../cep-location.resolver';
import { AwesomeApiCepLocationResolver } from './awesome-api-cep.resolver';
import { CachedCepLocationResolver } from './cached-cep-location.resolver';

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Resposta real da AwesomeAPI para o CEP de origem (83321-090)
const ORIGEM_BODY = {
  cep: '83321090',
  address: 'Rua Cassiano Ricardo',
  state: 'PR',
  district: 'Vargem Grande',
  lat: '-25.4446795',
  lng: '-49.1739807',
  city: 'Pinhais',
  city_ibge: '4119152',
};

describe('AwesomeApiCepLocationResolver', () => {
  const resolverWith = (fetchFn: jest.Mock, timeoutMs = 5000) =>
    new AwesomeApiCepLocationResolver(
      { baseUrl: 'https://cep.awesomeapi.com.br/json/', timeoutMs },
      fetchFn,
    );

  it('CEP válido → cidade, UF e coordenadas', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(200, ORIGEM_BODY));

    await expect(resolverWith(fetchFn).locate('83321090')).resolves.toEqual({
      latitude: -25.4446795,
      longitude: -49.1739807,
      cidade: 'Pinhais',
      uf: 'PR',
    });

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://cep.awesomeapi.com.br/json/83321090');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    [
      'HTTP 404 not_found',
      jsonResponse(404, {
        code: 'not_found',
        message: 'O CEP 99999999 nao foi encontrado',
      }),
    ],
    ['HTTP 400', jsonResponse(400, { code: 'invalid' })],
    ['200 com code not_found', jsonResponse(200, { code: 'not_found' })],
  ])(
    'CEP inexistente (%s) → 400 "CEP não encontrado."',
    async (_caso, response) => {
      const fetchFn = jest.fn().mockResolvedValue(response);

      await expect(resolverWith(fetchFn).locate('99999999')).rejects.toThrow(
        new BadRequestException('CEP não encontrado.'),
      );
    },
  );

  it('timeout → 503 controlado', async () => {
    // fetch que só termina quando o sinal de timeout aborta
    const fetchFn = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal!.addEventListener('abort', () =>
            reject(init.signal!.reason as Error),
          );
        }),
    );

    await expect(resolverWith(fetchFn, 20).locate('83321090')).rejects.toThrow(
      new ServiceUnavailableException(
        'O serviço de localização de CEP não respondeu a tempo. Tente novamente.',
      ),
    );
  });

  it('falha de rede → 503 controlado', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new TypeError('fetch failed'));

    await expect(
      resolverWith(fetchFn).locate('83321090'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it.each([500, 502, 429])('HTTP %d → 503 controlado', async (status) => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(status, {}));

    await expect(
      resolverWith(fetchFn).locate('83321090'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it.each([
    ['JSON inválido', new Response('<html>erro</html>', { status: 200 })],
    ['sem latitude', jsonResponse(200, { ...ORIGEM_BODY, lat: '' })],
    [
      'latitude não numérica',
      jsonResponse(200, { ...ORIGEM_BODY, lat: 'abc' }),
    ],
    [
      'latitude fora do intervalo',
      jsonResponse(200, { ...ORIGEM_BODY, lat: '-125' }),
    ],
    ['sem cidade', jsonResponse(200, { ...ORIGEM_BODY, city: '' })],
    ['sem UF', jsonResponse(200, { ...ORIGEM_BODY, state: undefined })],
    ['corpo vazio', jsonResponse(200, null)],
  ])(
    'resposta inválida (%s) → 503 (nunca coordenadas inventadas)',
    async (_caso, response) => {
      const fetchFn = jest.fn().mockResolvedValue(response);

      await expect(resolverWith(fetchFn).locate('83321090')).rejects.toThrow(
        new ServiceUnavailableException(
          'O serviço de localização de CEP devolveu uma resposta inválida.',
        ),
      );
    },
  );
});

describe('CachedCepLocationResolver', () => {
  const PINHAIS: CepLocation = {
    latitude: -25.44,
    longitude: -49.17,
    cidade: 'Pinhais',
    uf: 'PR',
  };

  const setup = (options: { ttlMs?: number; maxEntries?: number } = {}) => {
    let clock = 1_000_000;
    const inner = { locate: jest.fn().mockResolvedValue(PINHAIS) };
    const cached = new CachedCepLocationResolver(inner, options, () => clock);

    return {
      inner,
      cached,
      advance: (ms: number) => {
        clock += ms;
      },
    };
  };

  it('duas consultas do mesmo CEP dentro do TTL → 1 consulta externa', async () => {
    const { inner, cached } = setup({ ttlMs: 60_000 });

    await expect(cached.locate('83321090')).resolves.toEqual(PINHAIS);
    await expect(cached.locate('83321090')).resolves.toEqual(PINHAIS);

    expect(inner.locate).toHaveBeenCalledTimes(1);
  });

  it('depois do TTL consulta de novo', async () => {
    const { inner, cached, advance } = setup({ ttlMs: 60_000 });

    await cached.locate('83321090');
    advance(60_001);
    await cached.locate('83321090');

    expect(inner.locate).toHaveBeenCalledTimes(2);
  });

  it('consultas simultâneas do mesmo CEP compartilham a requisição', async () => {
    const { inner, cached } = setup();

    await Promise.all([
      cached.locate('83321090'),
      cached.locate('83321090'),
      cached.locate('83321090'),
    ]);

    expect(inner.locate).toHaveBeenCalledTimes(1);
  });

  it('falhas não ficam em cache', async () => {
    const { inner, cached } = setup();

    inner.locate.mockRejectedValueOnce(
      new ServiceUnavailableException('indisponível'),
    );

    await expect(cached.locate('83321090')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(cached.locate('83321090')).resolves.toEqual(PINHAIS);
    expect(inner.locate).toHaveBeenCalledTimes(2);
  });

  it('limite de entradas: remove o CEP mais antigo', async () => {
    const { inner, cached } = setup({ maxEntries: 2 });

    await cached.locate('11111111');
    await cached.locate('22222222');
    await cached.locate('33333333'); // remove 11111111
    await cached.locate('22222222'); // ainda em cache
    await cached.locate('11111111'); // consulta de novo

    expect(inner.locate.mock.calls.map(([cep]) => cep as string)).toEqual([
      '11111111',
      '22222222',
      '33333333',
      '11111111',
    ]);
  });

  it('devolve cópia: alterar o resultado não corrompe o cache', async () => {
    const { cached } = setup();

    const first = await cached.locate('83321090');
    first.cidade = 'Outra';

    await expect(cached.locate('83321090')).resolves.toEqual(PINHAIS);
  });
});
