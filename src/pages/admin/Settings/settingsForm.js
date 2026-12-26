import { maskCep, onlyDigits } from "../../../mappers/address.mapper";
import { formatMoney } from "../../../utils/cartItem";

// Campos editáveis (mesmos nomes do backend: GET/PATCH /admin/settings)
export const CAMPOS = {
  freteGratisAtivo: { label: "Frete grátis", tipo: "booleano" },
  freteGratisAcimaDe: { label: "Frete grátis acima de", tipo: "money" },
  faixa1MaxKm: { label: "Faixa 1 — distância máxima", tipo: "km" },
  faixa1Valor: { label: "Faixa 1 — valor", tipo: "money" },
  faixa2MaxKm: { label: "Faixa 2 — distância máxima", tipo: "km" },
  faixa2Valor: { label: "Faixa 2 — valor", tipo: "money" },
  faixa3MaxKm: { label: "Faixa 3 — distância máxima", tipo: "km" },
  faixa3Valor: { label: "Faixa 3 — valor", tipo: "money" },
  origemEndereco: { label: "Endereço de origem", tipo: "texto" },
  origemCep: { label: "CEP de origem", tipo: "cep" },
  cidadesCobertura: { label: "Cidades atendidas", tipo: "cidades" },
  personalizacaoPreco: { label: "Personalização", tipo: "money" },
  tamanhoEspecialPreco: { label: "Tamanho especial", tipo: "money" },
};

export const NOMES = Object.keys(CAMPOS);

// Teto do backend: acima disto o frete é sempre a combinar
export const LIMITE_ENTREGA_KM = 25;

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
    freteGratisAtivo: v.freteGratisAtivo === true,
    freteGratisAcimaDe: decimalText(v.freteGratisAcimaDe, 2),
    faixa1MaxKm: decimalText(v.faixa1MaxKm, null),
    faixa1Valor: decimalText(v.faixa1Valor, 2),
    faixa2MaxKm: decimalText(v.faixa2MaxKm, null),
    faixa2Valor: decimalText(v.faixa2Valor, 2),
    faixa3MaxKm: decimalText(v.faixa3MaxKm, null),
    faixa3Valor: decimalText(v.faixa3Valor, 2),
    origemEndereco: v.origemEndereco ?? "",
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
  if (tipo === "booleano") return value === true;
  if (tipo === "texto") return String(value ?? "").trim();

  return parseDecimal(value);
}

const vazio = (value) => String(value ?? "").trim() === "";

const mesmoValor = (name, atual, novo) => {
  if (CAMPOS[name].tipo === "booleano") return (atual === true) === novo;

  if (CAMPOS[name].tipo === "cidades") {
    return (
      (atual ?? []).map(normalizeCidade).join("|") ===
      novo.map(normalizeCidade).join("|")
    );
  }

  return atual === novo;
};

/** O campo foi mexido? Nunca configurado e ainda vazio não é alteração. */
export function mudou(name, antes, formValue) {
  if ((antes ?? null) === null && vazio(formValue)) return false;

  return !mesmoValor(name, antes ?? null, toApiValue(name, formValue));
}

/** Diferenças entre o que veio do backend e o formulário (só as reais). */
export function getAlteracoes(valoresAtuais, formValues) {
  return NOMES.filter((name) =>
    mudou(name, valoresAtuais?.[name], formValues[name])
  ).map((name) => ({
    name,
    antes: valoresAtuais?.[name] ?? null,
    depois: toApiValue(name, formValues[name]),
  }));
}

const FAIXAS_KM = ["faixa1MaxKm", "faixa2MaxKm", "faixa3MaxKm"];
const FAIXAS_VALOR = ["faixa1Valor", "faixa2Valor", "faixa3Valor"];

/**
 * Ordem entre as faixas (mesma regra do backend): distância crescente e preço
 * que não diminui. Compara só com as vizinhas já preenchidas; devolve a
 * mensagem do erro ou null.
 */
export function erroOrdemFaixas(name, values) {
  const km = FAIXAS_KM.includes(name);
  const lista = km ? FAIXAS_KM : FAIXAS_VALOR;
  const indice = lista.indexOf(name);

  if (indice < 0) return null;

  const numero = (campo) =>
    campo && !vazio(values[campo]) ? parseDecimal(values[campo]) : NaN;
  const valor = numero(name);
  const anterior = numero(lista[indice - 1]);
  const seguinte = numero(lista[indice + 1]);

  // Comparação com NaN é sempre falsa: vizinha vazia não gera erro
  if (km ? valor <= anterior : valor < anterior) {
    return km
      ? `Deve ser maior que a distância da faixa ${indice}.`
      : `Deve ser maior ou igual ao valor da faixa ${indice}.`;
  }

  if (km ? valor >= seguinte : valor > seguinte) {
    return km
      ? `Deve ser menor que a distância da faixa ${indice + 2}.`
      : `Deve ser menor ou igual ao valor da faixa ${indice + 2}.`;
  }

  return null;
}

/** Texto para o resumo "antes → depois". */
export function exibir(name, value) {
  if (value === null || value === undefined || value === "") return "—";

  const { tipo } = CAMPOS[name];

  if (tipo === "money") return formatMoney(value);
  if (tipo === "km") return `${String(value).replace(".", ",")} km`;
  if (tipo === "cep") return maskCep(value);
  if (tipo === "booleano") return value ? "Ligado" : "Desligado";
  if (tipo === "texto") return value;

  return value.join(", ");
}
