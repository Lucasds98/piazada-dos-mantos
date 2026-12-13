import {
  ShippingConfig,
  distanceKm,
  faltaParaFreteGratis,
  freteByDistance,
  isCidadeCoberta,
  isFreteGratis,
  normalizeCidade,
} from './shipping.rules';

// Valor inicial de FRETE_CIDADES_COBERTURA
const CIDADES_COBERTURA = [
  'Curitiba',
  'Pinhais',
  'Colombo',
  'Araucária',
  'Campo Largo',
  'Campo Magro',
  'Almirante Tamandaré',
  'São José dos Pinhais',
  'Piraquara',
  'Quatro Barras',
  'Fazenda Rio Grande',
];

// Valores iniciais definidos pela regra comercial
const CONFIG: ShippingConfig = {
  freteGratisAcimaDe: 300,
  faixa1MaxKm: 7,
  faixa1Valor: 10,
  faixa2MaxKm: 10,
  faixa2Valor: 15,
  faixa3Valor: 20,
  origemCep: '83321090',
  cidadesCobertura: CIDADES_COBERTURA.map(normalizeCidade),
};

/** Frete final = grátis acima do limite; senão pela faixa de distância. */
const frete = (subtotal: number, km: number, config = CONFIG) =>
  isFreteGratis(subtotal, config) ? 0 : freteByDistance(km, config).frete;

describe('regra comercial do frete', () => {
  it.each([
    [299.99, 5, 10],
    [300.0, 5, 10], // exatamente 300: NÃO é "acima de 300"
    [300.01, 5, 0],
    [300.01, 20, 0], // grátis mesmo acima de 10 km
    [200, 7, 10], // 7 km ainda é a faixa 1
    [200, 7.01, 15],
    [200, 10, 15], // 10 km ainda é a faixa 2
    [200, 10.01, 20],
  ])('subtotal %d + %d km → R$ %d', (subtotal, km, esperado) => {
    expect(frete(subtotal, km)).toBe(esperado);
  });

  it('faixa aplicada', () => {
    expect(freteByDistance(0, CONFIG).faixa).toBe('FAIXA_1');
    expect(freteByDistance(8, CONFIG).faixa).toBe('FAIXA_2');
    expect(freteByDistance(50, CONFIG).faixa).toBe('FAIXA_3');
  });

  it('configuração alterada → usa os valores novos', () => {
    const nova: ShippingConfig = {
      ...CONFIG,
      freteGratisAcimaDe: 500,
      faixa1MaxKm: 3,
      faixa1Valor: 8,
      faixa2MaxKm: 12,
      faixa2Valor: 18.5,
      faixa3Valor: 30,
    };

    expect(frete(400, 2, nova)).toBe(8); // 400 > 300, mas o limite agora é 500
    expect(frete(400, 5, nova)).toBe(18.5);
    expect(frete(400, 13, nova)).toBe(30);
    expect(frete(500.01, 13, nova)).toBe(0);
  });

  it('falta para o frete grátis (estritamente acima do limite)', () => {
    expect(faltaParaFreteGratis(299.99, CONFIG)).toBe(0.02);
    expect(faltaParaFreteGratis(300, CONFIG)).toBe(0.01);
    expect(faltaParaFreteGratis(200, CONFIG)).toBe(100.01);
    expect(faltaParaFreteGratis(300.01, CONFIG)).toBe(0);
  });
});

describe('cobertura por município', () => {
  it.each(CIDADES_COBERTURA)('%s → atendida', (cidade) => {
    expect(isCidadeCoberta(cidade, CONFIG)).toBe(true);
  });

  it.each(['Ponta Grossa', 'Londrina', 'São Paulo', 'Campina Grande do Sul'])(
    '%s → fora da cobertura',
    (cidade) => {
      expect(isCidadeCoberta(cidade, CONFIG)).toBe(false);
    },
  );

  it('compara sem acento, sem diferença de maiúsculas e espaços extras', () => {
    expect(isCidadeCoberta('SAO JOSE DOS PINHAIS', CONFIG)).toBe(true);
    expect(isCidadeCoberta('  araucaria ', CONFIG)).toBe(true);
    expect(isCidadeCoberta('Almirante   Tamandare', CONFIG)).toBe(true);
    expect(normalizeCidade('São José dos Pinhais')).toBe(
      'sao jose dos pinhais',
    );
  });

  it('não confunde nomes parecidos (comparação exata do município)', () => {
    expect(isCidadeCoberta('Curitibanos', CONFIG)).toBe(false);
    expect(isCidadeCoberta('Campo', CONFIG)).toBe(false);
  });
});

describe('distância física (Haversine)', () => {
  it('mesmo ponto → 0 km', () => {
    const point = { latitude: -25.4284, longitude: -49.2733 };

    expect(distanceKm(point, point)).toBe(0);
  });

  it('1 grau de latitude ≈ 111,19 km', () => {
    expect(
      distanceKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 }),
    ).toBeCloseTo(111.19, 1);
  });

  it('simétrica', () => {
    const a = { latitude: -25.43, longitude: -49.27 };
    const b = { latitude: -25.5, longitude: -49.2 };

    expect(distanceKm(a, b)).toBeCloseTo(distanceKm(b, a), 10);
  });
});
