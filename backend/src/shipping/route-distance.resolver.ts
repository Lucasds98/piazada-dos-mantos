import { HttpException } from '@nestjs/common';

import { Coordinates } from './shipping.rules';

/**
 * Distância por rota de motocicleta, injetada pelo token abaixo. Trocar o
 * provedor é só registrar outra implementação no ShippingModule.
 */
export const ROUTE_DISTANCE_RESOLVER = Symbol('ROUTE_DISTANCE_RESOLVER');

/** Ponto da rota: endereço completo (texto) ou coordenadas. */
export type RoutePoint = { endereco: string } | Coordinates;

/** Quem consulta: definido pelo servidor, nunca pelo navegador. */
export type OrigemConsulta = 'cotacao' | 'pedido';

/**
 * Recusada ANTES de chegar ao provedor (sem cota, sem chave, contador fora do
 * ar): com certeza nada foi cobrado por ela.
 */
export class ConsultaNaoRealizadaException extends HttpException {}

export interface RouteDistanceResolver {
  /**
   * Metros da rota de motocicleta. Deve lançar HttpException controlada em
   * caso de falha e NUNCA devolver distância em linha reta, de outro modo de
   * transporte ou estimada.
   */
  distanceMeters(
    origem: RoutePoint,
    destino: RoutePoint,
    consulta: OrigemConsulta,
  ): Promise<number>;
}
