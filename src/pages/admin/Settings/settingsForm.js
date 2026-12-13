import { maskCep, onlyDigits } from "../../../mappers/address.mapper";
import { formatMoney } from "../../../utils/cartItem";

// Campos editáveis (mesmos nomes do backend: GET/PATCH /admin/settings)
export const CAMPOS = {
  freteGratisAcimaDe: { label: "Frete grátis acima de", tipo: "money" },
  faixa1MaxKm: { label: "Faixa 1 — distância máxima", tipo: "km" },
  faixa1Valor: { label: "Faixa 1 — valor", tipo: "money" },
  faixa2MaxKm: { label: "Faixa 2 — distância máxima", tipo: "km" },
  faixa2Valor: { label: "Faixa 2 — valor", tipo: "money" },
  faixa3Valor: { label: "Faixa 3 — valor", tipo: "money" },
  origemCep: { label: "CEP de origem", tipo: "cep" },
  cidadesCobertura: { label: "Cidades atendidas", tipo: "cidades" },
  personalizacaoPreco: { label: "Personalização", tipo: "money" },
  tamanhoEspecialPreco: { label: "Tamanho especial", tipo: "money" },
};

export const NOMES = Object.keys(CAMPOS);

export const MONEY_PATTERN = /^\d{1,5}([.,]\d{1,2})?$/;
export const KM_PATTERN = /^\d{1,3}([.,]\d)?$/;

// "35,5" / "35.50" → 35.5 (NaN se não for número)
export const parseDecimal = (text) =>
  Number(
    String(text ?? "")
      .trim()
      .replace(",", ".")
  );

const decimalText = (value, casas) =>
  value === null || value === undefined
    ? ""
    : casas === null
      ? String(value).replace(".", ",")
      : Number(value).toFixed(casas).replace(".", ",");

// Mesma comparação do frete: sem acento, minúsculas, espaços simples
export const normalizeCidade = (cidade) =>
  cidade
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Valores do backend → valores do formulário (texto). */
export function toFormValues(valores) {
  const v = valores ?? {};

  return {
    freteGratisAcimaDe: decimalText(v.freteGratisAcimaDe, 2),
    faixa1MaxKm: decimalText(v.faixa1MaxKm, null),
    faixa1Valor: decimalText(v.faixa1Valor, 2),
    faixa2MaxKm: decimalText(v.faixa2MaxKm, null),
    faixa2Valor: decimalText(v.faixa2Valor, 2),
    faixa3Valor: decimalText(v.faixa3Valor, 2),
    origemCep: maskCep(v.origemCep ?? ""),
    cidadesCobertura: Array.isArray(v.cidadesCobertura)
      ? v.cidadesCobertura
      : [],
    personalizacaoPreco: decimalText(v.personalizacaoPreco, 2),
    tamanhoEspecialPreco: decimalText(v.tamanhoEspecialPreco, 2),
  };
}

/** Valor do formulário → valor da API (número, dígitos ou lista). */
export function toApiValue(name, value) {
  const { tipo } = CAMPOS[name];

  if (tipo === "cep") return onlyDigits(value);
  if (tipo === "cidades") return value;

  return parseDecimal(value);
}

const mesmoValor = (name, atual, novo) => {
  if (CAMPOS[name].tipo === "cidades") {
    return (
      (atual ?? []).map(normalizeCidade).join("|") ===
      novo.map(normalizeCidade).join("|")
    );
  }

  return atual === novo;
};

/** Diferenças entre o que veio do backend e o formulário (só as reais). */
export function getAlteracoes(valoresAtuais, formValues) {
  return NOMES.map((name) => ({
    name,
    antes: valoresAtuais?.[name] ?? null,
    depois: toApiValue(name, formValues[name]),
  })).filter(({ name, antes, depois }) => !mesmoValor(name, antes, depois));
}

/** Texto para o resumo "antes → depois". */
export function exibir(name, value) {
  if (value === null || value === undefined || value === "") return "—";

  const { tipo } = CAMPOS[name];

  if (tipo === "money") return formatMoney(value);
  if (tipo === "km") return `${String(value).replace(".", ",")} km`;
  if (tipo === "cep") return maskCep(value);

  return value.join(", ");
}
