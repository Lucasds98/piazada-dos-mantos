import { Coordinates } from './shipping.rules';

/**
 * Distância por rota de carro, injetada pelo token abaixo. Trocar o provedor
 * é só registrar outra implementação no ShippingModule.
 */
export const ROUTE_DISTANCE_RESOLVER = Symbol('ROUTE_DISTANCE_RESOLVER');

/** Ponto da rota: endereço completo (texto) ou coordenadas. */
export type RoutePoint = { endereco: string } | Coordinates;

export interface RouteDistanceResolver {
  /**
   * Metros da rota de carro. Deve lançar HttpException controlada em caso de
   * falha e NUNCA devolver distância em linha reta ou estimada.
   */
  distanceMeters(origem: RoutePoint, destino: RoutePoint): Promise<number>;
}
