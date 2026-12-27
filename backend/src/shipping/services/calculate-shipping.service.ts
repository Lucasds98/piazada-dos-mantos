import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import {
  CEP_LOCATION_RESOLVER,
  type CepLocation,
  type CepLocationResolver,
} from '../cep-location.resolver';
import {
  ROUTE_DISTANCE_RESOLVER,
  type RouteDistanceResolver,
  type RoutePoint,
} from '../route-distance.resolver';
import {
  ShippingFaixa,
  faltaParaFreteGratis,
  freteByDistance,
  isFreteGratis,
  isLocalCoberto,
} from '../shipping.rules';
import {
  type ClienteConsulta,
  ShippingRateLimiter,
} from './shipping-rate-limiter.service';
import { ShippingSettingsService } from './shipping-settings.service';

/**
 * Modalidade de entrega da cotação. Hoje existe só a entrega local da loja
 * (sem transportadora). prazoDiasUteis = null: prazo de entrega ainda NÃO
 * configurado (decisão comercial pendente); o frontend não deve estimá-lo.
 */
export interface ShippingModalidade {
  codigo: 'ENTREGA_LOCAL';
  nome: string;
  prazoDiasUteis: number | null;
}

export const ENTREGA_LOCAL: Readonly<ShippingModalidade> = Object.freeze({
  codigo: 'ENTREGA_LOCAL',
  nome: 'Entrega local',
  prazoDiasUteis: null,
});

/** Endereço completo de entrega (checkout e pedido). */
export interface ShippingAddress {
  endereco: string;
  numero: string;
  bairro: string;
  cidade: string;
  estado: string;
}

interface ShippingBase {
  cep: string;
  cidade: string;
  uf: string;
  subtotal: number;
}

export interface ShippingCalculado extends ShippingBase {
  resultado: 'CALCULADO';
  modalidade: ShippingModalidade;
  frete: number;
  total: number;
  freteGratis: boolean;
  faltaParaFreteGratis: number;
  /** Rota de carro, em km. */
  distanciaKm: number;
  faixa: ShippingFaixa;
}

/**
 * Sem valor de frete: não há total e o pedido não pode ser criado.
 * A_COMBINAR: área atendida, rota acima do limite. OUTRA_CIDADE: município
 * ou estado fora da cobertura (a rota nem é consultada).
 */
export interface ShippingNaoCalculado extends ShippingBase {
  resultado: 'A_COMBINAR' | 'OUTRA_CIDADE';
  mensagem: string;
  frete: null;
  total: null;
  distanciaKm: number | null;
}

export type ShippingResult = ShippingCalculado | ShippingNaoCalculado;

const money = (value: number) => Number(value.toFixed(2));

const formatCep = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;

const semNumero = (numero: string) => /^s\/?n$/i.test(numero.trim());

/**
 * Fonte única do cálculo de frete (cotação e criação do pedido).
 *   1. configuração (Setting) — ausente/inválida → 503
 *   2. CEP de destino normalizado (8 dígitos) — inválido → 400
 *   3. CEP → localização (cidade + UF) — inexistente → 400, provedor
 *      indisponível → 503
 *   4. cidade/UF fora da cobertura → OUTRA_CIDADE (sem consultar a rota)
 *   5. distância da rota de carro, dentro do limite de consultas do cliente
 *      (senão 429) — provedor indisponível → 503 (nunca linha reta)
 *   6. rota acima do limite → A_COMBINAR (antes do frete grátis)
 *   7. frete grátis, se ligado; senão, valor da faixa
 */
@Injectable()
export class CalculateShippingService {
  constructor(
    private readonly shippingSettings: ShippingSettingsService,
    @Inject(CEP_LOCATION_RESOLVER)
    private readonly locationResolver: CepLocationResolver,
    @Inject(ROUTE_DISTANCE_RESOLVER)
    private readonly routeResolver: RouteDistanceResolver,
    private readonly rateLimiter: ShippingRateLimiter,
  ) {}

  /**
   * Com `endereco`, a rota vai até o endereço completo; sem ele (carrinho),
   * é uma estimativa até o ponto do CEP.
   */
  async execute(params: {
    cliente: ClienteConsulta;
    cep: string;
    subtotal: number;
    itens: number;
    endereco?: ShippingAddress;
  }): Promise<ShippingResult> {
    const config = await this.shippingSettings.get();

    const cep = params.cep.replace(/\D/g, '');

    if (!/^\d{8}$/.test(cep)) {
      throw new BadRequestException('CEP inválido. Informe 8 dígitos.');
    }

    const { endereco } = params;
    const local = await this.locationResolver.locate(cep);
    const base = {
      cep,
      cidade: local.cidade,
      uf: local.uf,
      subtotal: money(params.subtotal),
    };

    // O CEP e o endereço digitado precisam estar na cobertura: um CEP de
    // Curitiba num endereço de outra cidade não recebe as faixas locais
    const coberto =
      isLocalCoberto(local, config) &&
      (!endereco ||
        isLocalCoberto(
          { cidade: endereco.cidade, uf: endereco.estado },
          config,
        ));

    if (!coberto) {
      return {
        ...base,
        resultado: 'OUTRA_CIDADE',
        mensagem:
          'Este endereço fica fora de Curitiba e Região Metropolitana. Consulte o frete com a loja.',
        frete: null,
        total: null,
        distanciaKm: null,
      };
    }

    const origem = {
      endereco: `${config.origemEndereco}, ${formatCep(config.origemCep)}, Brasil`,
    };
    const destino = this.destino(cep, local, endereco);
    const metros = await this.rateLimiter.executar(
      params.cliente,
      JSON.stringify([origem, destino]),
      () => this.routeResolver.distanceMeters(origem, destino),
    );

    // Faixa pela distância exata; o valor exibido é arredondado
    const distancia = metros / 1000;
    const distanciaKm = Number(distancia.toFixed(2));
    const faixa = freteByDistance(distancia, config);

    if (!faixa) {
      return {
        ...base,
        resultado: 'A_COMBINAR',
        mensagem:
          'Este endereço fica além da distância de entrega com valor fixo. O frete é combinado diretamente com a loja.',
        frete: null,
        total: null,
        distanciaKm,
      };
    }

    const freteGratis = isFreteGratis(base.subtotal, config);
    const frete = freteGratis ? 0 : faixa.frete;

    return {
      ...base,
      resultado: 'CALCULADO',
      modalidade: { ...ENTREGA_LOCAL },
      frete,
      total: money(base.subtotal + frete),
      freteGratis,
      faltaParaFreteGratis: faltaParaFreteGratis(base.subtotal, config),
      distanciaKm,
      faixa: freteGratis ? 'GRATIS' : faixa.faixa,
    };
  }

  private destino(
    cep: string,
    local: CepLocation,
    endereco?: ShippingAddress,
  ): RoutePoint {
    if (!endereco) {
      return { latitude: local.latitude, longitude: local.longitude };
    }

    const rua = semNumero(endereco.numero)
      ? endereco.endereco
      : `${endereco.endereco}, ${endereco.numero}`;

    return {
      endereco: `${rua}, ${endereco.bairro}, ${endereco.cidade}/${endereco.estado}, ${formatCep(cep)}, Brasil`,
    };
  }
}
