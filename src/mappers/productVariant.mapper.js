// Valores do schema (Prisma) aceitos pela API
export const VARIANT_MODEL_OPTIONS = [
  { value: "TORCEDOR", label: "Torcedor" },
  { value: "JOGADOR", label: "Jogador" },
  { value: "TORCEDOR_JOGADOR", label: "Torcedor/Jogador" },
  { value: "RETRO", label: "Retrô" },
];

export const SLEEVE_OPTIONS = [
  { value: "SHORT", label: "Manga curta" },
  { value: "LONG", label: "Manga comprida" },
  { value: "SLEEVELESS", label: "Sem manga (regata)" },
];

export const AVAILABILITY_OPTIONS = [
  { value: "PRONTA_ENTREGA", label: "Pronta entrega" },
  { value: "SOB_ENCOMENDA", label: "Sob encomenda" },
];

export const labelOfOption = (options, value) =>
  options.find((option) => option.value === value)?.label ?? value;

/**
 * Sugere o modelo da primeira oferta a partir da categoria do produto.
 * Só sugere quando é inequívoco (Camisas Retrô → RETRO); caso contrário,
 * mantém o padrão do formulário. O administrador pode alterar.
 */
export function suggestVariantModel(product) {
  return product?.category?.slug === "camisas-retro" ? "RETRO" : undefined;
}

function toNumber(value) {
  if (value === "" || value === null || value === undefined) return undefined;

  const number = Number(String(value).replace(",", "."));

  return Number.isNaN(number) ? undefined : number;
}

// Converte a variante da API para os valores do formulário
export function toVariantFormValues(variant) {
  return {
    nome: variant?.nome ?? "",
    sku: variant?.sku ?? "",
    modelo: variant?.modelo ?? "TORCEDOR",
    manga: variant?.manga ?? "SHORT",
    preco: variant?.preco != null ? String(variant.preco) : "",
    prazoDias: variant?.prazoDias != null ? String(variant.prazoDias) : "",
    ordem: variant?.ordem != null ? String(variant.ordem) : "0",
    ativo: variant?.ativo ?? true,
    descricao: variant?.descricao ?? "",
  };
}

// Monta o payload com somente os campos do DTO de variante.
// disponibilidade (legado) não é mais enviada: o modo de venda é calculado
// por tamanho (estoque + aceitaEncomenda). Prazo vazio = sem prazo (null).
export function toVariantPayload(values) {
  return {
    nome: values.nome?.trim(),
    sku: values.sku?.trim(),
    modelo: values.modelo,
    manga: values.manga,
    descricao: values.descricao?.trim() || null,
    preco: toNumber(values.preco),
    prazoDias: toNumber(values.prazoDias) ?? null,
    ordem: toNumber(values.ordem) ?? 0,
    ativo: values.ativo,
  };
}
