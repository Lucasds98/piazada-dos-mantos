import { MUNICIPIOS_RMC } from './rmc';
import {
  LIMITE_ENTREGA_KM,
  ShippingConfig,
  faltaParaFreteGratis,
  freteByDistance,
  isFreteGratis,
  isLocalCoberto,
  normalizeCidade,
} from './shipping.rules';

// Regra comercial: 5 km R$ 10, 10 km R$ 20, 25 km R$ 30, acima a combinar
const CONFIG: ShippingConfig = {
  freteGratisAtivo: false,
  freteGratisAcimaDe: null,
  faixa1MaxKm: 5,
  faixa1Valor: 10,
  faixa2MaxKm: 10,
  faixa2Valor: 20,
  faixa3MaxKm: 25,
  faixa3Valor: 30,
  origemCep: '80000000',
  origemEndereco: 'Rua de Teste, 1, Curitiba/PR',
  cidadesCobertura: MUNICIPIOS_RMC.map(normalizeCidade),
};

const COM_GRATIS: ShippingConfig = {
  ...CONFIG,
  freteGratisAtivo: true,
  freteGratisAcimaDe: 300,
};

describe('faixas por distância da rota (limites inclusivos)', () => {
  it.each([
    [0, 'FAIXA_1', 10],
    [4.999, 'FAIXA_1', 10],
    [5, 'FAIXA_1', 10],
    [5.001, 'FAIXA_2', 20],
    [10, 'FAIXA_2', 20],
    [10.001, 'FAIXA_3', 30],
    [25, 'FAIXA_3', 30],
  ])('%d km → %s, R$ %d', (km, faixa, frete) => {
    expect(freteByDistance(km, CONFIG)).toEqual({ faixa, frete });
  });

  it.each([25.001, 40, 5000])('%d km → a combinar (sem valor)', (km) => {
    expect(freteByDistance(km, CONFIG)).toBeNull();
  });

  it('configuração alterada → usa os valores novos', () => {
    const nova = {
      ...CONFIG,
      faixa1MaxKm: 3,
      faixa2Valor: 18.5,
      faixa3MaxKm: 15,
    };

    expect(freteByDistance(4, nova)?.frete).toBe(18.5);
    expect(freteByDistance(15.1, nova)).toBeNull();
  });

  it('teto de 25 km vale mesmo com uma configuração maior', () => {
    expect(LIMITE_ENTREGA_KM).toBe(25);
    expect(freteByDistance(26, { ...CONFIG, faixa3MaxKm: 100 })).toBeNull();
  });
});

describe('frete grátis', () => {
  it('desligado: nunca é grátis nem anuncia quanto falta', () => {
    const desligado = { ...COM_GRATIS, freteGratisAtivo: false };

    expect(isFreteGratis(99999, desligado)).toBe(false);
    expect(faltaParaFreteGratis(10, desligado)).toBe(0);
  });

  it('ligado: estritamente acima do limite', () => {
    expect(isFreteGratis(300, COM_GRATIS)).toBe(false);
    expect(isFreteGratis(300.01, COM_GRATIS)).toBe(true);
    expect(faltaParaFreteGratis(300, COM_GRATIS)).toBe(0.01);
    expect(faltaParaFreteGratis(200, COM_GRATIS)).toBe(100.01);
    expect(faltaParaFreteGratis(300.01, COM_GRATIS)).toBe(0);
  });
});

describe('cobertura por município e UF', () => {
  const coberto = (cidade: string, uf = 'PR') =>
    isLocalCoberto({ cidade, uf }, CONFIG);

  it('são os 29 municípios oficiais, sem repetição', () => {
    expect(MUNICIPIOS_RMC).toHaveLength(29);
    expect(new Set(MUNICIPIOS_RMC.map(normalizeCidade)).size).toBe(29);
  });

  it.each([...MUNICIPIOS_RMC])('%s/PR → atendida', (cidade) => {
    expect(coberto(cidade)).toBe(true);
  });

  it.each(['Ponta Grossa', 'Londrina', 'Paranaguá', 'Curitibanos', 'Campo'])(
    '%s/PR → fora da cobertura',
    (cidade) => {
      expect(coberto(cidade)).toBe(false);
    },
  );

  it.each([
    ['Rio Negro', 'MS'],
    ['Colombo', 'SP'],
    ['Curitiba', ''],
  ])('mesmo nome em outro estado: %s/%s → fora', (cidade, uf) => {
    expect(coberto(cidade, uf)).toBe(false);
  });

  it('compara sem acento, maiúsculas e espaços extras', () => {
    expect(coberto('SAO JOSE DOS PINHAIS', 'pr')).toBe(true);
    expect(coberto('Almirante   Tamandare', ' PR ')).toBe(true);
  });
});
