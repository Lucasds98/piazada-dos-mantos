import { createHash } from 'crypto';

import { SHIPPING_SETTING_KEYS } from '../shipping/services/shipping-settings.service';
import { normalizeCidade } from '../shipping/shipping.rules';

/**
 * Configurações editáveis no admin: SOMENTE estas chaves de Setting (as que
 * o frete e o cálculo de preço já usam). Qualquer outra chave é recusada.
 */
export type AdminSettingType = 'money' | 'km' | 'cep' | 'cidades';

export const ADMIN_SETTING_FIELDS = {
  personalizacaoPreco: {
    chave: 'PERSONALIZACAO_PRECO',
    tipo: 'money',
    descricao: 'Valor da personalização com nome e número',
  },
  tamanhoEspecialPreco: {
    chave: 'TAMANHO_ESPECIAL_PRECO',
    tipo: 'money',
    descricao: 'Valor adicional para tamanhos acima de XXL',
  },
  freteGratisAcimaDe: {
    chave: SHIPPING_SETTING_KEYS.freteGratisAcimaDe,
    tipo: 'money',
    descricao: 'Frete grátis para subtotal ACIMA deste valor (R$).',
  },
  faixa1MaxKm: {
    chave: SHIPPING_SETTING_KEYS.faixa1MaxKm,
    tipo: 'km',
    descricao: 'Distância máxima (km) da faixa 1.',
  },
  faixa1Valor: {
    chave: SHIPPING_SETTING_KEYS.faixa1Valor,
    tipo: 'money',
    descricao: 'Frete (R$) da faixa 1.',
  },
  faixa2MaxKm: {
    chave: SHIPPING_SETTING_KEYS.faixa2MaxKm,
    tipo: 'km',
    descricao: 'Distância máxima (km) da faixa 2.',
  },
  faixa2Valor: {
    chave: SHIPPING_SETTING_KEYS.faixa2Valor,
    tipo: 'money',
    descricao: 'Frete (R$) da faixa 2.',
  },
  faixa3Valor: {
    chave: SHIPPING_SETTING_KEYS.faixa3Valor,
    tipo: 'money',
    descricao: 'Frete (R$) acima da faixa 2.',
  },
  origemCep: {
    chave: SHIPPING_SETTING_KEYS.origemCep,
    tipo: 'cep',
    descricao: 'CEP de origem da loja (cálculo da distância).',
  },
  cidadesCobertura: {
    chave: SHIPPING_SETTING_KEYS.cidadesCobertura,
    tipo: 'cidades',
    descricao: 'Municípios da entrega local, separados por vírgula.',
  },
} as const satisfies Record<
  string,
  { chave: string; tipo: AdminSettingType; descricao: string }
>;

export type AdminSettingField = keyof typeof ADMIN_SETTING_FIELDS;

export const ADMIN_SETTING_NAMES = Object.keys(
  ADMIN_SETTING_FIELDS,
) as AdminSettingField[];

export const ADMIN_SETTING_KEYS = ADMIN_SETTING_NAMES.map(
  (name) => ADMIN_SETTING_FIELDS[name].chave,
);

export type AdminSettingValue = number | string | string[] | null;

export interface StoredSetting {
  chave: string;
  valor: string;
  updatedAt: Date;
}

/** Valor gravado (texto) → valor tipado; ilegível → null. */
export function parseSetting(
  tipo: AdminSettingType,
  valor: string,
): AdminSettingValue {
  if (tipo === 'cep') {
    const cep = valor.replace(/\D/g, '');

    return /^\d{8}$/.test(cep) ? cep : null;
  }

  if (tipo === 'cidades') {
    const cidades = splitCidades(valor);

    return cidades.length ? cidades : null;
  }

  const number = Number(valor.replace(',', '.'));

  return Number.isFinite(number) && number >= 0 ? number : null;
}

/** Valor tipado → texto gravado (no mesmo formato dos registros atuais). */
export function serializeSetting(
  tipo: AdminSettingType,
  value: number | string | string[],
): string {
  if (tipo === 'money') return Number(value).toFixed(2);

  if (tipo === 'km') return String(Number(value));

  if (tipo === 'cidades') return uniqueCidades(value as string[]).join(',');

  return String(value).replace(/\D/g, '');
}

function splitCidades(valor: string) {
  return uniqueCidades(valor.split(','));
}

/** Sem vazios e sem repetidas (comparação igual à do frete). */
export function uniqueCidades(cidades: string[]) {
  const vistas = new Set<string>();

  return cidades
    .map((cidade) => cidade.trim().replace(/\s+/g, ' '))
    .filter((cidade) => {
      const chave = normalizeCidade(cidade);

      if (!chave || vistas.has(chave)) return false;

      vistas.add(chave);
      return true;
    });
}

/**
 * Versão do conjunto (impressão digital das datas de alteração): muda se
 * QUALQUER uma das configurações for alterada por outra pessoa.
 */
export function settingsVersion(rows: StoredSetting[]) {
  const porChave = new Map(rows.map((row) => [row.chave, row]));

  const base = ADMIN_SETTING_KEYS.map((chave) => {
    const row = porChave.get(chave);

    return `${chave}=${row ? new Date(row.updatedAt).toISOString() : '-'}`;
  }).join('|');

  return createHash('sha256').update(base).digest('hex').slice(0, 32);
}

/** Resposta do GET/PATCH: valores tipados + versão + pendências. */
export function toAdminSettings(rows: StoredSetting[]) {
  const porChave = new Map(rows.map((row) => [row.chave, row]));

  const valores = {} as Record<AdminSettingField, AdminSettingValue>;
  const ausentes: AdminSettingField[] = [];
  const invalidas: AdminSettingField[] = [];

  let atualizadoEm: Date | null = null;

  for (const name of ADMIN_SETTING_NAMES) {
    const { chave, tipo } = ADMIN_SETTING_FIELDS[name];
    const row = porChave.get(chave);

    if (!row) {
      valores[name] = null;
      ausentes.push(name);
      continue;
    }

    valores[name] = parseSetting(tipo, row.valor);

    if (valores[name] === null) invalidas.push(name);

    if (!atualizadoEm || row.updatedAt > atualizadoEm) {
      atualizadoEm = row.updatedAt;
    }
  }

  return {
    valores,
    versao: settingsVersion(rows),
    atualizadoEm,
    ausentes,
    invalidas,
  };
}
