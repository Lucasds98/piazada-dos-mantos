import { createHash } from 'crypto';

import { SHIPPING_SETTING_KEYS } from '../shipping/services/shipping-settings.service';
import { MUNICIPIOS_RMC } from '../shipping/rmc';
import { normalizeCidade } from '../shipping/shipping.rules';

/**
 * Configurações editáveis no admin: SOMENTE estas chaves de Setting (as que
 * o frete e o cálculo de preço já usam). Qualquer outra chave é recusada.
 */
export type AdminSettingType =
  'money' | 'km' | 'cep' | 'cidades' | 'booleano' | 'texto';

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
  freteGratisAtivo: {
    chave: SHIPPING_SETTING_KEYS.freteGratisAtivo,
    tipo: 'booleano',
    descricao: 'Frete grátis ligado (true) ou desligado (false).',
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
  faixa3MaxKm: {
    chave: SHIPPING_SETTING_KEYS.faixa3MaxKm,
    tipo: 'km',
    descricao: 'Distância máxima (km) da faixa 3. Acima dela: a combinar.',
  },
  faixa3Valor: {
    chave: SHIPPING_SETTING_KEYS.faixa3Valor,
    tipo: 'money',
    descricao: 'Frete (R$) da faixa 3.',
  },
  origemCep: {
    chave: SHIPPING_SETTING_KEYS.origemCep,
    tipo: 'cep',
    descricao: 'CEP de origem da loja (cálculo da distância).',
  },
  origemEndereco: {
    chave: SHIPPING_SETTING_KEYS.origemEndereco,
    tipo: 'texto',
    descricao: 'Endereço de origem da loja (início da rota).',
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

export type AdminSettingValue = number | string | string[] | boolean | null;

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

  if (tipo === 'booleano') {
    return valor === 'true' ? true : valor === 'false' ? false : null;
  }

  if (tipo === 'texto') return valor.trim() || null;

  const number = Number(valor.replace(',', '.'));

  return Number.isFinite(number) && number >= 0 ? number : null;
}

/** Valor tipado → texto gravado (no mesmo formato dos registros atuais). */
export function serializeSetting(
  tipo: AdminSettingType,
  value: number | string | string[] | boolean,
): string {
  if (tipo === 'money') return Number(value).toFixed(2);

  if (tipo === 'km') return String(Number(value));

  if (tipo === 'cidades') return uniqueCidades(value as string[]).join(',');

  if (tipo === 'booleano') return value === true ? 'true' : 'false';

  if (tipo === 'texto') return String(value).trim();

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

/**
 * O que vale quando a chave nunca foi gravada (mesmos padrões do
 * ShippingSettingsService): frete grátis desligado e cobertura nos 29
 * municípios da RMC. As demais não têm padrão.
 */
function valorPadrao(tipo: AdminSettingType): AdminSettingValue {
  if (tipo === 'booleano') return false;
  if (tipo === 'cidades') return [...MUNICIPIOS_RMC];

  return null;
}

/**
 * Ausência que não é pendência: o valor do frete grátis só é exigido com ele
 * ligado; sem lista de cidades valem os 29 municípios da RMC.
 */
function isOpcional(
  name: AdminSettingField,
  valores: Record<AdminSettingField, AdminSettingValue>,
) {
  return (
    name === 'freteGratisAtivo' ||
    name === 'cidadesCobertura' ||
    (name === 'freteGratisAcimaDe' && valores.freteGratisAtivo !== true)
  );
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
      valores[name] = valorPadrao(tipo);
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
    ausentes: ausentes.filter((name) => !isOpcional(name, valores)),
    invalidas,
  };
}
