import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import {
  CEP_LOCATION_RESOLVER,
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
  /** Rota de motocicleta, em km. */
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

/** Só o CEP foi conferido (carrinho): a cidade é atendida, frete por calcular. */
export interface ShippingCoberto extends ShippingBase {
  resultado: 'COBERTO';
  mensagem: string;
  frete: null;
  total: null;
  distanciaKm: null;
}

export type ShippingResult = ShippingCalculado | ShippingNaoCalculado;

const money = (value: number) => Number(value.toFixed(2));

const formatCep = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;

const semNumero = (numero: string) => /^s\/?n$/i.test(numero.trim());

/**
 * Fonte única do cálculo de frete (cotação do checkout e criação do pedido).
 * O carrinho usa só `checkCoverage`, que nunca consulta a rota.
 *   1. configuração (Setting) — ausente/inválida → 503
 *   2. CEP de destino normalizado (8 dígitos) — inválido → 400
 *   3. CEP → localização (cidade + UF) — inexistente → 400, provedor
 *      indisponível → 503
 *   4. cidade/UF fora da cobertura → OUTRA_CIDADE (sem consultar a rota)
 *   5. distância da rota de moto, dentro do limite de consultas do cliente e
 *      da cota diária da loja (senão 429) — provedor indisponível → 503
 *      (nunca linha reta)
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

  /** Passos 1 a 4, só pelo CEP: sem rota, sem valor e sem custo. */
  async checkCoverage(params: {
    cep: string;
    subtotal: number;
  }): Promise<ShippingCoberto | ShippingNaoCalculado> {
    const { config, local, base } = await this.localizar(params);

    if (!isLocalCoberto(local, config)) return this.outraCidade(base);

    return {
      ...base,
      resultado: 'COBERTO',
      mensagem:
        'Atendemos esta região. O valor do frete é calculado no checkout, com o endereço completo.',
      frete: null,
      total: null,
      distanciaKm: null,
    };
  }

  /**
   * `endereco` é obrigatório: a consulta paga da rota só acontece até o
   * endereço completo.
   */
  async execute(params: {
    cliente: ClienteConsulta;
    cep: string;
    subtotal: number;
    itens: number;
    endereco: ShippingAddress;
  }): Promise<ShippingResult> {
    const { config, local, base } = await this.localizar(params);
    const { endereco } = params;

    // O CEP e o endereço digitado precisam estar na cobertura: um CEP de
    // Curitiba num endereço de outra cidade não recebe as faixas locais
    const coberto =
      isLocalCoberto(local, config) &&
      isLocalCoberto({ cidade: endereco.cidade, uf: endereco.estado }, config);

    if (!coberto) return this.outraCidade(base);

    const origem = {
      endereco: `${config.origemEndereco}, ${formatCep(config.origemCep)}, Brasil`,
    };
    const destino = this.destino(base.cep, endereco);
    const metros = await this.rateLimiter.executar(
      params.cliente,
      JSON.stringify([origem, destino]),
      () =>
        this.routeResolver.distanceMeters(
          origem,
          destino,
          params.cliente.origem,
        ),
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

  /** Passos 1 a 3: configuração, CEP válido e a cidade dele. */
  private async localizar(params: { cep: string; subtotal: number }) {
    const config = await this.shippingSettings.get();
    const cep = params.cep.replace(/\D/g, '');

    if (!/^\d{8}$/.test(cep)) {
      throw new BadRequestException('CEP inválido. Informe 8 dígitos.');
    }

    const local = await this.locationResolver.locate(cep);
    const base: ShippingBase = {
      cep,
      cidade: local.cidade,
      uf: local.uf,
      subtotal: money(params.subtotal),
    };

    return { config, local, base };
  }

  private outraCidade(base: ShippingBase): ShippingNaoCalculado {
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

  private destino(cep: string, endereco: ShippingAddress): RoutePoint {
    const rua = semNumero(endereco.numero)
      ? endereco.endereco
      : `${endereco.endereco}, ${endereco.numero}`;

    return {
      endereco: `${rua}, ${endereco.bairro}, ${endereco.cidade}/${endereco.estado}, ${formatCep(cep)}, Brasil`,
    };
  }
}
