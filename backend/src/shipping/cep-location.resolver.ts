import { Coordinates } from './shipping.rules';

/**
 * Resolução CEP → localização, injetada pelo token abaixo. Trocar o
 * provedor é só registrar outra implementação no ShippingModule; a regra
 * comercial e o cálculo da distância não mudam.
 */
export const CEP_LOCATION_RESOLVER = Symbol('CEP_LOCATION_RESOLVER');

export interface CepLocation extends Coordinates {
  /** Município como devolvido pelo provedor (ex.: "São José dos Pinhais"). */
  cidade: string;
  uf: string;
}

export interface CepLocationResolver {
  /**
   * cep com 8 dígitos. Deve lançar HttpException controlada em caso de
   * falha (CEP inexistente, indisponibilidade, resposta inválida) e nunca
   * devolver coordenadas inventadas.
   */
  locate(cep: string): Promise<CepLocation>;
}
