import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { SettingsService } from '../../settings/settings.service';
import { ShippingConfig, normalizeCidade } from '../shipping.rules';

/** Chaves de Setting usadas pelo frete (cadastradas via POST /api/settings). */
export const SHIPPING_SETTING_KEYS = {
  freteGratisAcimaDe: 'FRETE_GRATIS_ACIMA_DE',
  faixa1MaxKm: 'FRETE_FAIXA_1_MAX_KM',
  faixa1Valor: 'FRETE_FAIXA_1_VALOR',
  faixa2MaxKm: 'FRETE_FAIXA_2_MAX_KM',
  faixa2Valor: 'FRETE_FAIXA_2_VALOR',
  faixa3Valor: 'FRETE_FAIXA_3_VALOR',
  origemCep: 'FRETE_ORIGEM_CEP',
  // Lista separada por vírgula: "Curitiba,Pinhais,..."
  cidadesCobertura: 'FRETE_CIDADES_COBERTURA',
} as const;

type NumericKey = Exclude<
  keyof ShippingConfig,
  'origemCep' | 'cidadesCobertura'
>;

/**
 * Lê e valida a configuração de frete do Setting. Ausente ou inválida →
 * 503 controlado (nunca um frete "0" por falta de configuração).
 */
@Injectable()
export class ShippingSettingsService {
  constructor(private readonly settingsService: SettingsService) {}

  async get(): Promise<ShippingConfig> {
    const entries = Object.entries(SHIPPING_SETTING_KEYS) as [
      keyof ShippingConfig,
      string,
    ][];

    const missing: string[] = [];
    const raw: Partial<Record<keyof ShippingConfig, string>> = {};

    await Promise.all(
      entries.map(async ([field, chave]) => {
        try {
          raw[field] = (await this.settingsService.findByKey(chave)).valor;
        } catch (error) {
          if (error instanceof NotFoundException) {
            missing.push(chave);
            return;
          }

          throw error;
        }
      }),
    );

    if (missing.length) {
      throw new ServiceUnavailableException(
        `Frete não configurado. Cadastre: ${missing.sort().join(', ')}.`,
      );
    }

    const invalid: string[] = [];

    const number = (field: NumericKey) => {
      const value = Number(String(raw[field]).replace(',', '.'));

      if (!Number.isFinite(value) || value < 0) {
        invalid.push(SHIPPING_SETTING_KEYS[field]);
      }

      return value;
    };

    const config: ShippingConfig = {
      freteGratisAcimaDe: number('freteGratisAcimaDe'),
      faixa1MaxKm: number('faixa1MaxKm'),
      faixa1Valor: number('faixa1Valor'),
      faixa2MaxKm: number('faixa2MaxKm'),
      faixa2Valor: number('faixa2Valor'),
      faixa3Valor: number('faixa3Valor'),
      origemCep: String(raw.origemCep).replace(/\D/g, ''),
      cidadesCobertura: [
        ...new Set(
          String(raw.cidadesCobertura)
            .split(',')
            .map((cidade) => normalizeCidade(cidade))
            .filter(Boolean),
        ),
      ],
    };

    if (!/^\d{8}$/.test(config.origemCep)) {
      invalid.push(SHIPPING_SETTING_KEYS.origemCep);
    }

    if (!config.cidadesCobertura.length) {
      invalid.push(SHIPPING_SETTING_KEYS.cidadesCobertura);
    }

    // As faixas precisam ser crescentes
    if (!invalid.length && config.faixa1MaxKm >= config.faixa2MaxKm) {
      invalid.push(
        `${SHIPPING_SETTING_KEYS.faixa1MaxKm} < ${SHIPPING_SETTING_KEYS.faixa2MaxKm}`,
      );
    }

    if (invalid.length) {
      throw new ServiceUnavailableException(
        `Configuração de frete inválida: ${invalid.join(', ')}.`,
      );
    }

    return config;
  }
}
