import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { SettingsService } from '../../settings/settings.service';
import { CepLocation, CepLocationResolver } from '../cep-location.resolver';
import {
  CalculateShippingService,
  ENTREGA_LOCAL,
} from './calculate-shipping.service';
import { ShippingSettingsService } from './shipping-settings.service';

const ORIGEM_CEP = '83321090';
const ORIGEM: CepLocation = {
  latitude: -25.4447,
  longitude: -49.174,
  cidade: 'Pinhais',
  uf: 'PR',
};
const KM_PER_DEGREE = 111.195; // 1° de latitude (raio médio 6371 km)

const CIDADES =
  'Curitiba,Pinhais,Colombo,Araucária,Campo Largo,Campo Magro,Almirante Tamandaré,São José dos Pinhais,Piraquara,Quatro Barras,Fazenda Rio Grande';

// Valores iniciais definidos para produção
const SETTINGS: Record<string, string> = {
  FRETE_GRATIS_ACIMA_DE: '300.00',
  FRETE_FAIXA_1_MAX_KM: '7',
  FRETE_FAIXA_1_VALOR: '10.00',
  FRETE_FAIXA_2_MAX_KM: '10',
  FRETE_FAIXA_2_VALOR: '15.00',
  FRETE_FAIXA_3_VALOR: '20.00',
  FRETE_ORIGEM_CEP: ORIGEM_CEP,
  FRETE_CIDADES_COBERTURA: CIDADES,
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

/** Resolvedor de teste: origem fixa; destino a `km` ao norte, na `cidade`. */
function resolverAt(km: number, cidade = 'Curitiba') {
  const locate = jest.fn((cep: string) =>
    Promise.resolve<CepLocation>(
      cep === ORIGEM_CEP
        ? ORIGEM
        : {
            latitude: ORIGEM.latitude + km / KM_PER_DEGREE,
            longitude: ORIGEM.longitude,
            cidade,
            uf: 'PR',
          },
    ),
  );

  return { locate } as CepLocationResolver & { locate: jest.Mock };
}

function serviceWith(
  resolver: CepLocationResolver,
  values: Record<string, string> = SETTINGS,
) {
  return new CalculateShippingService(
    new ShippingSettingsService(settingsServiceWith(values)),
    resolver,
  );
}

const quote = (
  resolver: CepLocationResolver,
  subtotal: number,
  values?: Record<string, string>,
) =>
  serviceWith(resolver, values).execute({
    cep: '80010-000',
    subtotal,
    itens: 1,
  });

const without = (chave: string) =>
  Object.fromEntries(Object.entries(SETTINGS).filter(([k]) => k !== chave));

describe('CalculateShippingService — cobertura', () => {
  it.each(CIDADES.split(','))('%s → aceita', async (cidade) => {
    const result = await quote(resolverAt(5, cidade), 100);

    expect(result).toMatchObject({ frete: 10, faixa: 'FAIXA_1' });
  });

  it('cidade fora da lista → 409, sem consultar a origem', async () => {
    const resolver = resolverAt(5, 'Ponta Grossa');

    await expect(quote(resolver, 100)).rejects.toThrow(
      new ConflictException(
        'O CEP 80010-000 (Ponta Grossa/PR) está fora da área de entrega local.',
      ),
    );
    expect(resolver.locate).not.toHaveBeenCalledWith(ORIGEM_CEP);
  });

  it('R$ 500 fora da cobertura → rejeita (não vira frete grátis)', async () => {
    await expect(quote(resolverAt(50, 'Londrina'), 500)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('cobertura vem do Setting (lista alterada passa a valer)', async () => {
    const values = { ...SETTINGS, FRETE_CIDADES_COBERTURA: 'Curitiba' };

    await expect(
      quote(resolverAt(5, 'Pinhais'), 100, values),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      quote(resolverAt(5, 'Curitiba'), 100, values),
    ).resolves.toMatchObject({ frete: 10 });
  });

  it('comparação ignora acentos e maiúsculas do provedor', async () => {
    await expect(
      quote(resolverAt(5, 'SAO JOSE DOS PINHAIS'), 100),
    ).resolves.toMatchObject({ frete: 10 });
  });
});

describe('CalculateShippingService — distância e grátis', () => {
  it.each([
    [5, 10],
    [6.99, 10],
    [7.05, 15],
    [9.95, 15],
    [10.05, 20],
    [25, 20],
  ])('%d km → R$ %d', async (km, frete) => {
    const result = await quote(resolverAt(km), 200);

    expect(result.frete).toBe(frete);
    expect(result.total).toBe(200 + frete);
  });

  it('R$ 300,00 exatos pagam frete', async () => {
    await expect(quote(resolverAt(5), 300)).resolves.toMatchObject({
      frete: 10,
      total: 310,
      freteGratis: false,
      faltaParaFreteGratis: 0.01,
    });
  });

  it('R$ 300,01 → grátis', async () => {
    await expect(quote(resolverAt(5), 300.01)).resolves.toMatchObject({
      frete: 0,
      total: 300.01,
      freteGratis: true,
      faixa: 'GRATIS',
    });
  });

  it('R$ 500 + mais de 10 km (dentro da cobertura) → grátis, sem consultar a origem', async () => {
    const resolver = resolverAt(25, 'Fazenda Rio Grande');

    const result = await quote(resolver, 500);

    expect(result).toMatchObject({
      frete: 0,
      freteGratis: true,
      distanciaKm: null,
    });
    expect(resolver.locate).toHaveBeenCalledTimes(1);
  });

  it('abaixo do limite: origem 83321090 do Setting é usada no cálculo', async () => {
    const resolver = resolverAt(5);

    const result = await quote(resolver, 120);

    expect(resolver.locate).toHaveBeenCalledWith('80010000');
    expect(resolver.locate).toHaveBeenCalledWith(ORIGEM_CEP);
    expect(result).toEqual({
      cep: '80010000',
      modalidade: {
        codigo: 'ENTREGA_LOCAL',
        nome: 'Entrega local',
        prazoDiasUteis: null,
      },
      subtotal: 120,
      frete: 10,
      total: 130,
      freteGratis: false,
      faltaParaFreteGratis: 180.01,
      distanciaKm: 5,
      faixa: 'FAIXA_1',
    });
  });

  it('configuração alterada no Setting → cálculo usa a nova', async () => {
    const result = await quote(resolverAt(3), 400, {
      ...SETTINGS,
      FRETE_GRATIS_ACIMA_DE: '500',
      FRETE_FAIXA_1_VALOR: '12,50',
    });

    expect(result).toMatchObject({ frete: 12.5, total: 412.5 });
  });
});

describe('CalculateShippingService — modalidade', () => {
  it.each([
    ['faixa', 120],
    ['frete grátis', 400],
  ])(
    '%s → entrega local, prazo não configurado (null, nunca estimado)',
    async (_caso, subtotal) => {
      const result = await quote(resolverAt(5), subtotal);

      expect(result.modalidade).toEqual({
        codigo: 'ENTREGA_LOCAL',
        nome: 'Entrega local',
        prazoDiasUteis: null,
      });
    },
  );

  it('cada cotação recebe a sua cópia (a constante não é compartilhada)', async () => {
    const primeira = await quote(resolverAt(5), 120);
    const segunda = await quote(resolverAt(5), 120);

    expect(primeira.modalidade).not.toBe(segunda.modalidade);
    expect(ENTREGA_LOCAL.prazoDiasUteis).toBeNull();
    expect(Object.isFrozen(ENTREGA_LOCAL)).toBe(true);
  });
});

describe('CalculateShippingService — erros controlados', () => {
  it('origem não configurada → 503 (nunca frete 0), mesmo acima do limite', async () => {
    for (const subtotal of [100, 999]) {
      await expect(
        quote(resolverAt(5), subtotal, without('FRETE_ORIGEM_CEP')),
      ).rejects.toThrow(
        new ServiceUnavailableException(
          'Frete não configurado. Cadastre: FRETE_ORIGEM_CEP.',
        ),
      );
    }
  });

  it('cobertura não configurada → 503', async () => {
    await expect(
      quote(resolverAt(5), 100, without('FRETE_CIDADES_COBERTURA')),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('falha do provedor propaga o erro controlado (sem frete inventado)', async () => {
    const resolver: CepLocationResolver = {
      locate: jest
        .fn()
        .mockRejectedValue(
          new ServiceUnavailableException('Serviço de CEP indisponível.'),
        ),
    };

    await expect(quote(resolver, 100)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(quote(resolver, 999)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('CEP de destino inválido → 400 (sem consultar o provedor)', async () => {
    const resolver = resolverAt(5);

    await expect(
      serviceWith(resolver).execute({ cep: '8001', subtotal: 100, itens: 1 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(resolver.locate).not.toHaveBeenCalled();
  });
});

describe('ShippingSettingsService', () => {
  const get = (values: Record<string, string>) =>
    new ShippingSettingsService(settingsServiceWith(values)).get();

  it('lê e converte a configuração (vírgula decimal, CEP só dígitos, cidades normalizadas)', async () => {
    const config = await get({
      ...SETTINGS,
      FRETE_FAIXA_2_VALOR: '15,90',
      FRETE_ORIGEM_CEP: '83321-090',
      FRETE_CIDADES_COBERTURA: ' Curitiba , São José dos Pinhais,,curitiba ',
    });

    expect(config).toEqual({
      freteGratisAcimaDe: 300,
      faixa1MaxKm: 7,
      faixa1Valor: 10,
      faixa2MaxKm: 10,
      faixa2Valor: 15.9,
      faixa3Valor: 20,
      origemCep: '83321090',
      cidadesCobertura: ['curitiba', 'sao jose dos pinhais'],
    });
  });

  it('nenhuma chave cadastrada → 503 listando todas', async () => {
    await expect(get({})).rejects.toThrow(
      'Frete não configurado. Cadastre: FRETE_CIDADES_COBERTURA, FRETE_FAIXA_1_MAX_KM, FRETE_FAIXA_1_VALOR, FRETE_FAIXA_2_MAX_KM, FRETE_FAIXA_2_VALOR, FRETE_FAIXA_3_VALOR, FRETE_GRATIS_ACIMA_DE, FRETE_ORIGEM_CEP.',
    );
  });

  it.each([
    [
      'valor não numérico',
      { FRETE_FAIXA_1_VALOR: 'dez' },
      'FRETE_FAIXA_1_VALOR',
    ],
    ['valor negativo', { FRETE_FAIXA_3_VALOR: '-1' }, 'FRETE_FAIXA_3_VALOR'],
    ['CEP de origem vazio', { FRETE_ORIGEM_CEP: ' ' }, 'FRETE_ORIGEM_CEP'],
    ['CEP de origem curto', { FRETE_ORIGEM_CEP: '8332' }, 'FRETE_ORIGEM_CEP'],
    [
      'cobertura vazia',
      { FRETE_CIDADES_COBERTURA: ' , ' },
      'FRETE_CIDADES_COBERTURA',
    ],
    [
      'faixas fora de ordem',
      { FRETE_FAIXA_1_MAX_KM: '10', FRETE_FAIXA_2_MAX_KM: '7' },
      'FRETE_FAIXA_1_MAX_KM < FRETE_FAIXA_2_MAX_KM',
    ],
  ])('%s → 503 controlado', async (_caso, override, chave) => {
    const error = await get({ ...SETTINGS, ...override }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as Error).message).toContain(chave);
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
