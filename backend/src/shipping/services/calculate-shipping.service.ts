import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';

import {
  CEP_LOCATION_RESOLVER,
  type CepLocationResolver,
} from '../cep-location.resolver';
import {
  ShippingFaixa,
  distanceKm,
  faltaParaFreteGratis,
  freteByDistance,
  isCidadeCoberta,
  isFreteGratis,
} from '../shipping.rules';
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

export interface ShippingResult {
  cep: string;
  modalidade: ShippingModalidade;
  subtotal: number;
  frete: number;
  total: number;
  freteGratis: boolean;
  faltaParaFreteGratis: number;
  /** Só quando a distância foi realmente calculada; senão null. */
  distanciaKm: number | null;
  faixa: ShippingFaixa;
}

const money = (value: number) => Number(value.toFixed(2));

const formatCep = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;

/**
 * Fonte única do cálculo de frete (cotação e criação do pedido).
 *   1. configuração (Setting) — ausente/inválida → 503
 *   2. CEP de destino normalizado (8 dígitos) — inválido → 400
 *   3. CEP → localização (cidade + coordenadas) — inexistente → 400,
 *      provedor indisponível → 503
 *   4. cidade fora da cobertura → 409 (nem grátis, nem faixa)
 *   5. subtotal acima do limite → grátis
 *   6. distância física até a origem → faixa de preço
 */
@Injectable()
export class CalculateShippingService {
  constructor(
    private readonly shippingSettings: ShippingSettingsService,
    @Inject(CEP_LOCATION_RESOLVER)
    private readonly locationResolver: CepLocationResolver,
  ) {}

  async execute(params: {
    cep: string;
    subtotal: number;
    itens: number;
  }): Promise<ShippingResult> {
    const config = await this.shippingSettings.get();

    const cep = params.cep.replace(/\D/g, '');

    if (!/^\d{8}$/.test(cep)) {
      throw new BadRequestException('CEP inválido. Informe 8 dígitos.');
    }

    const destino = await this.locationResolver.locate(cep);

    // Cobertura por município: fora dela não há frete local (nem grátis)
    if (!isCidadeCoberta(destino.cidade, config)) {
      throw new ConflictException(
        `O CEP ${formatCep(cep)} (${destino.cidade}/${destino.uf}) está fora da área de entrega local.`,
      );
    }

    const subtotal = money(params.subtotal);
    const result = {
      cep,
      modalidade: { ...ENTREGA_LOCAL },
      subtotal,
      faltaParaFreteGratis: faltaParaFreteGratis(subtotal, config),
    };

    // Acima do limite: grátis em toda a área de cobertura
    if (isFreteGratis(subtotal, config)) {
      return {
        ...result,
        frete: 0,
        total: subtotal,
        freteGratis: true,
        distanciaKm: null,
        faixa: 'GRATIS',
      };
    }

    const origem = await this.locationResolver.locate(config.origemCep);

    // Faixa pela distância exata; o valor exibido é arredondado
    const distancia = distanceKm(origem, destino);
    const { faixa, frete } = freteByDistance(distancia, config);

    return {
      ...result,
      frete,
      total: money(subtotal + frete),
      freteGratis: false,
      distanciaKm: Number(distancia.toFixed(2)),
      faixa,
    };
  }
}
