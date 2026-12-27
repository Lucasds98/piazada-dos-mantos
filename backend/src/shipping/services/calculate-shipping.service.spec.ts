import {
  BadRequestException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { SettingsService } from '../../settings/settings.service';
import { CepLocation } from '../cep-location.resolver';
import { GoogleRoutesDistanceResolver } from '../providers/google-routes-distance.resolver';
import { MUNICIPIOS_RMC } from '../rmc';
import {
  CalculateShippingService,
  ENTREGA_LOCAL,
  ShippingAddress,
  ShippingCalculado,
} from './calculate-shipping.service';
import { ShippingRateLimiter } from './shipping-rate-limiter.service';
import { ShippingSettingsService } from './shipping-settings.service';

const CLIENTE = { usuarioId: 10, origem: 'cotacao' } as const;

const SETTINGS: Record<string, string> = {
  FRETE_FAIXA_1_MAX_KM: '5',
  FRETE_FAIXA_1_VALOR: '10.00',
  FRETE_FAIXA_2_MAX_KM: '10',
  FRETE_FAIXA_2_VALOR: '20.00',
  FRETE_FAIXA_3_MAX_KM: '25',
  FRETE_FAIXA_3_VALOR: '30.00',
  FRETE_ORIGEM_CEP: '80000000',
  FRETE_ORIGEM_ENDERECO: 'Rua de Teste, 1, Curitiba/PR',
};
const GRATIS_300 = {
  ...SETTINGS,
  FRETE_GRATIS_ATIVO: 'true',
  FRETE_GRATIS_ACIMA_DE: '300.00',
};

const ENDERECO: ShippingAddress = {
  endereco: 'Rua XV de Novembro',
  numero: '100',
  bairro: 'Centro',
  cidade: 'Curitiba',
  estado: 'PR',
};

function settingsServiceWith(values: Record<string, string>) {
  return {
    findByKey: jest.fn((chave: string) =>
      chave in values
        ? Promise.resolve({ chave, valor: values[chave] })
        : Promise.reject(
            new NotFoundException(`Configuração "${chave}" não encontrada.`),
          ),
    ),
  } as unknown as SettingsService;
}

function setup({
  metros = 3000,
  cidade = 'Curitiba',
  uf = 'PR',
  values = SETTINGS,
}: {
  metros?: number;
  cidade?: string;
  uf?: string;
  values?: Record<string, string>;
} = {}) {
  const locate = jest.fn(() =>
    Promise.resolve<CepLocation>({
      latitude: -25.43,
      longitude: -49.27,
      cidade,
      uf,
    }),
  );
  const distanceMeters = jest.fn(() => Promise.resolve(metros));
  const service = new CalculateShippingService(
    new ShippingSettingsService(settingsServiceWith(values)),
    { locate },
    { distanceMeters },
    new ShippingRateLimiter(),
  );
  // Cada chamada é de outro cliente: os limites têm testes próprios
  let usuarioId = 0;
  const quote = (subtotal = 100, endereco = ENDERECO) =>
    service.execute({
      cliente: { usuarioId: ++usuarioId, origem: 'cotacao' },
      cep: '80010-000',
      subtotal,
      itens: 1,
      endereco,
    });

  return { service, quote, locate, distanceMeters };
}

describe('CalculateShippingService — faixas', () => {
  it.each([
    [1200, 10, 'FAIXA_1'],
    [5000, 10, 'FAIXA_1'],
    [5001, 20, 'FAIXA_2'],
    [10000, 20, 'FAIXA_2'],
    [10001, 30, 'FAIXA_3'],
    [25000, 30, 'FAIXA_3'],
  ])('rota de %d m → CALCULADO R$ %d (%s)', async (metros, frete, faixa) => {
    await expect(setup({ metros }).quote(200)).resolves.toMatchObject({
      resultado: 'CALCULADO',
      frete,
      total: 200 + frete,
      faixa,
      freteGratis: false,
    });
  });

  it('resposta completa do frete calculado', async () => {
    await expect(setup({ metros: 4567 }).quote(120)).resolves.toEqual({
      resultado: 'CALCULADO',
      cep: '80010000',
      cidade: 'Curitiba',
      uf: 'PR',
      modalidade: ENTREGA_LOCAL,
      subtotal: 120,
      frete: 10,
      total: 130,
      freteGratis: false,
      faltaParaFreteGratis: 0,
      distanciaKm: 4.57,
      faixa: 'FAIXA_1',
    });
  });

  it('cada cotação recebe a sua cópia da modalidade', async () => {
    const { quote } = setup();
    const a = (await quote()) as ShippingCalculado;
    const b = (await quote()) as ShippingCalculado;

    expect(a.modalidade).not.toBe(b.modalidade);
    expect(Object.isFrozen(ENTREGA_LOCAL)).toBe(true);
  });
});

describe('CalculateShippingService — A_COMBINAR', () => {
  it.each([25001, 60000])(
    'rota de %d m → sem frete e sem total',
    async (metros) => {
      await expect(setup({ metros }).quote()).resolves.toMatchObject({
        resultado: 'A_COMBINAR',
        frete: null,
        total: null,
        distanciaKm: Number((metros / 1000).toFixed(2)),
      });
    },
  );

  it('município da RMC distante (Adrianópolis) → A_COMBINAR, não OUTRA_CIDADE', async () => {
    await expect(
      setup({ metros: 130000, cidade: 'Adrianópolis' }).quote(),
    ).resolves.toMatchObject({ resultado: 'A_COMBINAR' });
  });
});

describe('CalculateShippingService — cidade e estado', () => {
  it.each([...MUNICIPIOS_RMC])(
    '%s/PR usa as faixas (lista padrão)',
    async (cidade) => {
      await expect(setup({ cidade }).quote()).resolves.toMatchObject({
        resultado: 'CALCULADO',
        frete: 10,
      });
    },
  );

  it.each([
    ['Ponta Grossa', 'PR'],
    ['São Paulo', 'SP'],
    ['Rio Negro', 'MS'], // homônima de Rio Negro/PR
  ])(
    '%s/%s → OUTRA_CIDADE, sem consultar a rota (sem custo)',
    async (cidade, uf) => {
      const { quote, distanceMeters } = setup({
        cidade,
        uf,
        values: GRATIS_300,
      });

      await expect(quote(500)).resolves.toMatchObject({
        resultado: 'OUTRA_CIDADE',
        cidade,
        uf,
        frete: null,
        total: null,
        distanciaKm: null,
      });
      expect(distanceMeters).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['cidade', { cidade: 'Joinville' }],
    ['estado', { estado: 'SC' }],
  ])(
    'CEP de Curitiba com %s do endereço fora → OUTRA_CIDADE',
    async (_caso, extra) => {
      await expect(
        setup().quote(100, { ...ENDERECO, ...extra }),
      ).resolves.toMatchObject({ resultado: 'OUTRA_CIDADE' });
    },
  );

  it('lista do painel substitui a padrão', async () => {
    const values = { ...SETTINGS, FRETE_CIDADES_COBERTURA: 'Curitiba' };

    await expect(
      setup({ values, cidade: 'Pinhais' }).quote(),
    ).resolves.toMatchObject({ resultado: 'OUTRA_CIDADE' });
    await expect(setup({ values }).quote()).resolves.toMatchObject({
      resultado: 'CALCULADO',
    });
  });
});

describe('CalculateShippingService — cobertura pelo CEP (carrinho)', () => {
  it.each([...MUNICIPIOS_RMC])(
    '%s/PR → COBERTO, sem valor e sem consultar a rota',
    async (cidade) => {
      const { service, distanceMeters } = setup({ cidade });

      await expect(
        service.checkCoverage({ cep: '80010-000', subtotal: 100 }),
      ).resolves.toEqual({
        resultado: 'COBERTO',
        cep: '80010000',
        cidade,
        uf: 'PR',
        subtotal: 100,
        mensagem: expect.stringContaining('checkout') as string,
        frete: null,
        total: null,
        distanciaKm: null,
      });
      expect(distanceMeters).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['Ponta Grossa', 'PR'],
    ['Rio Negro', 'MS'],
  ])('%s/%s → OUTRA_CIDADE', async (cidade, uf) => {
    await expect(
      setup({ cidade, uf }).service.checkCoverage({
        cep: '80010000',
        subtotal: 100,
      }),
    ).resolves.toMatchObject({ resultado: 'OUTRA_CIDADE', frete: null });
  });

  it('CEP inválido → 400; frete não configurado → 503', async () => {
    await expect(
      setup().service.checkCoverage({ cep: '8001', subtotal: 100 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup({ values: {} }).service.checkCoverage({
        cep: '80010000',
        subtotal: 100,
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('CalculateShippingService — frete grátis', () => {
  it('desligado (padrão): cobra a faixa mesmo em pedido alto', async () => {
    await expect(setup().quote(5000)).resolves.toMatchObject({
      frete: 10,
      freteGratis: false,
      faltaParaFreteGratis: 0,
    });
  });

  it('desligado com valor guardado: continua cobrando', async () => {
    const values = { ...GRATIS_300, FRETE_GRATIS_ATIVO: 'false' };

    await expect(setup({ values }).quote(5000)).resolves.toMatchObject({
      frete: 10,
      freteGratis: false,
    });
  });

  it('ligado: só acima do limite', async () => {
    const { quote } = setup({ values: GRATIS_300 });

    await expect(quote(300)).resolves.toMatchObject({
      frete: 10,
      faltaParaFreteGratis: 0.01,
    });
    await expect(quote(300.01)).resolves.toMatchObject({
      frete: 0,
      total: 300.01,
      freteGratis: true,
      faixa: 'GRATIS',
    });
  });

  it('25 km exatos → grátis; acima de 25 km → A_COMBINAR, nunca grátis', async () => {
    await expect(
      setup({ values: GRATIS_300, metros: 25000 }).quote(5000),
    ).resolves.toMatchObject({ resultado: 'CALCULADO', frete: 0 });
    await expect(
      setup({ values: GRATIS_300, metros: 25001 }).quote(5000),
    ).resolves.toMatchObject({ resultado: 'A_COMBINAR', frete: null });
  });
});

describe('CalculateShippingService — rota', () => {
  it.each([
    ['100', 'Rua XV de Novembro, 100, Centro, Curitiba/PR, 80010-000, Brasil'],
    ['S/N', 'Rua XV de Novembro, Centro, Curitiba/PR, 80010-000, Brasil'],
  ])(
    'com endereço (número %s): rota até o endereço',
    async (numero, endereco) => {
      const { quote, distanceMeters } = setup();

      await quote(100, { ...ENDERECO, numero });

      expect(distanceMeters).toHaveBeenCalledWith(
        { endereco: 'Rua de Teste, 1, Curitiba/PR, 80000-000, Brasil' },
        { endereco },
        'cotacao',
      );
    },
  );

  it('rota indisponível → 503; não usa linha reta nem frete grátis', async () => {
    const { quote, distanceMeters } = setup({ values: GRATIS_300 });
    distanceMeters.mockRejectedValue(new ServiceUnavailableException('rota'));

    await expect(quote(100)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(quote(5000)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

/** Provedor real com fetch simulado: nenhum teste chama o Google. */
describe('CalculateShippingService — rota de moto do Google', () => {
  const comGoogle = (body: unknown, values = SETTINGS) => {
    const fetchFn = jest.fn<Promise<Response>, [string, RequestInit?]>(() =>
      Promise.resolve(new Response(JSON.stringify(body))),
    );
    const service = new CalculateShippingService(
      new ShippingSettingsService(settingsServiceWith(values)),
      {
        locate: () =>
          Promise.resolve({
            latitude: -25.43,
            longitude: -49.27,
            cidade: 'Curitiba',
            uf: 'PR',
          }),
      },
      new GoogleRoutesDistanceResolver(
        {
          apiKey: 'ficticia',
          // Fixo: fora da pausa da virada do dia
          relogio: {
            data: () => Date.UTC(2026, 5, 10, 19),
            decorrido: () => 0,
          },
        },
        () => Promise.resolve(),
        fetchFn,
      ),
      new ShippingRateLimiter(),
    );
    const quote = (subtotal: number) =>
      service.execute({
        cliente: CLIENTE,
        cep: '80010000',
        subtotal,
        itens: 1,
        endereco: ENDERECO,
      });

    return { quote, fetchFn };
  };

  it.each([
    [5000, 'CALCULADO', 10],
    [5001, 'CALCULADO', 20],
    [10000, 'CALCULADO', 20],
    [10001, 'CALCULADO', 30],
    [25000, 'CALCULADO', 30],
    [25001, 'A_COMBINAR', null],
  ])('%d m de moto → %s, frete %s', async (metros, resultado, frete) => {
    const { quote, fetchFn } = comGoogle({
      routes: [{ distanceMeters: metros }],
    });

    await expect(quote(100)).resolves.toMatchObject({ resultado, frete });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchFn.mock.calls[0][1]?.body as string)).toMatchObject({
      travelMode: 'TWO_WHEELER',
    });
  });

  it('sem rota de moto → 503, mesmo com frete grátis; não tenta outro modo', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const { quote, fetchFn } = comGoogle({}, GRATIS_300);

    await expect(quote(5000)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('CalculateShippingService — limite de consultas', () => {
  const params = {
    cep: '80010000',
    subtotal: 100,
    itens: 1,
    endereco: ENDERECO,
  };

  it('cotação repetida em seguida → 429, sem nova consulta de rota', async () => {
    const { service, distanceMeters } = setup();

    await service.execute({ ...params, cliente: CLIENTE });

    await expect(
      service.execute({ ...params, cliente: CLIENTE }),
    ).rejects.toMatchObject({ status: 429 });
    expect(distanceMeters).toHaveBeenCalledTimes(1);
  });

  it('número diferente na mesma rua é outro destino', async () => {
    const { service, distanceMeters } = setup();

    for (const numero of ['1', '9000']) {
      await service.execute({
        ...params,
        cliente: CLIENTE,
        endereco: { ...ENDERECO, numero },
      });
    }

    expect(distanceMeters).toHaveBeenCalledTimes(2);
  });

  it('outra cidade não consulta a rota nem consome o limite', async () => {
    const { service, distanceMeters } = setup({ cidade: 'Ponta Grossa' });

    for (let i = 0; i < 50; i++) {
      await expect(
        service.execute({ ...params, cliente: CLIENTE }),
      ).resolves.toMatchObject({ resultado: 'OUTRA_CIDADE' });
    }

    expect(distanceMeters).not.toHaveBeenCalled();
  });
});

describe('CalculateShippingService — erros controlados', () => {
  it('CEP inválido → 400, sem consultar provedores', async () => {
    const { service, locate, distanceMeters } = setup();

    await expect(
      service.execute({
        cliente: CLIENTE,
        cep: '8001',
        subtotal: 100,
        itens: 1,
        endereco: ENDERECO,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(locate).not.toHaveBeenCalled();
    expect(distanceMeters).not.toHaveBeenCalled();
  });

  it('provedor de CEP fora do ar → 503', async () => {
    const { quote, locate } = setup();
    locate.mockRejectedValue(new ServiceUnavailableException('cep'));

    await expect(quote()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('ShippingSettingsService', () => {
  const get = (values: Record<string, string>) =>
    new ShippingSettingsService(settingsServiceWith(values)).get();

  it('sem frete grátis nem cidades: desligado e os 29 municípios', async () => {
    const config = await get(SETTINGS);

    expect(config).toMatchObject({
      freteGratisAtivo: false,
      freteGratisAcimaDe: null,
      faixa3MaxKm: 25,
      origemEndereco: 'Rua de Teste, 1, Curitiba/PR',
    });
    expect(config.cidadesCobertura).toHaveLength(29);
  });

  it('vírgula decimal, CEP só dígitos e cidades normalizadas', async () => {
    await expect(
      get({
        ...SETTINGS,
        FRETE_FAIXA_2_VALOR: '20,90',
        FRETE_ORIGEM_CEP: '80000-000',
        FRETE_CIDADES_COBERTURA: ' Curitiba , São José dos Pinhais,,curitiba ',
      }),
    ).resolves.toMatchObject({
      faixa2Valor: 20.9,
      origemCep: '80000000',
      cidadesCobertura: ['curitiba', 'sao jose dos pinhais'],
    });
  });

  it('nada cadastrado → 503 listando só as obrigatórias', async () => {
    await expect(get({})).rejects.toThrow(
      'Frete não configurado. Cadastre: FRETE_FAIXA_1_MAX_KM, FRETE_FAIXA_1_VALOR, FRETE_FAIXA_2_MAX_KM, FRETE_FAIXA_2_VALOR, FRETE_FAIXA_3_MAX_KM, FRETE_FAIXA_3_VALOR, FRETE_ORIGEM_CEP, FRETE_ORIGEM_ENDERECO.',
    );
  });

  it.each([
    ['valor não numérico', { FRETE_FAIXA_1_VALOR: 'dez' }, 'FAIXA_1_VALOR'],
    ['valor negativo', { FRETE_FAIXA_3_VALOR: '-1' }, 'FAIXA_3_VALOR'],
    ['CEP de origem curto', { FRETE_ORIGEM_CEP: '8332' }, 'ORIGEM_CEP'],
    ['endereço vazio', { FRETE_ORIGEM_ENDERECO: ' ' }, 'ORIGEM_ENDERECO'],
    ['cobertura vazia', { FRETE_CIDADES_COBERTURA: ',' }, 'CIDADES_COBERTURA'],
    [
      'faixa 1 ≥ faixa 2',
      { FRETE_FAIXA_1_MAX_KM: '10' },
      'FRETE_FAIXA_1_MAX_KM < FRETE_FAIXA_2_MAX_KM',
    ],
    [
      'faixa 2 ≥ faixa 3',
      { FRETE_FAIXA_3_MAX_KM: '10' },
      'FRETE_FAIXA_2_MAX_KM < FRETE_FAIXA_3_MAX_KM',
    ],
    ['faixa 3 acima do teto', { FRETE_FAIXA_3_MAX_KM: '26' }, 'máximo 25'],
    ['grátis ligado sem valor', { FRETE_GRATIS_ATIVO: 'true' }, 'ACIMA_DE'],
  ])('%s → 503 controlado', async (_caso, override, texto) => {
    const error = await get({ ...SETTINGS, ...override }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as Error).message).toContain(texto);
  });

  it('erro inesperado do banco não vira "não configurado"', async () => {
    const settingsService = {
      findByKey: jest.fn().mockRejectedValue(new Error('conexão perdida')),
    } as unknown as SettingsService;

    await expect(
      new ShippingSettingsService(settingsService).get(),
    ).rejects.toThrow('conexão perdida');
  });
});
