// Adicional de preço de cada tamanho (backend: especial + adicional)
export const SEM_ADICIONAL = "SEM";
export const ADICIONAL_PADRAO = "PADRAO";
export const ADICIONAL_PROPRIO = "PROPRIO";

function tipoAdicional({ especial, adicional }) {
  if (!especial) return SEM_ADICIONAL;

  return adicional === null ? ADICIONAL_PADRAO : ADICIONAL_PROPRIO;
}

/** Tamanho da API → linha do formulário (textos). */
export function toSizeRow(size) {
  return {
    chave: `id-${size.id}`,
    id: size.id,
    nome: size.nome,
    codigoFornecedor: size.codigoFornecedor ?? "",
    ativo: size.ativo,
    tipoAdicional: tipoAdicional(size),
    valorAdicional:
      size.adicional === null
        ? ""
        : Number(size.adicional).toFixed(2).replace(".", ","),
    versoesVinculadas: size.versoesVinculadas ?? 0,
  };
}

/**
 * Linhas do formulário → corpo do PUT /sizes/grades/:grade. A ordem é a da
 * lista; o que existia e não está mais nela vai em `removidos`.
 */
export function toSizeGradePayload(rows, { versao, tamanhos }) {
  const mantidos = new Set(rows.map((row) => row.id));

  return {
    versao,
    tamanhos: rows.map((row) => ({
      ...(row.id && { id: row.id }),
      nome: row.nome.trim().replace(/\s+/g, " "),
      codigoFornecedor: row.codigoFornecedor.trim() || null,
      ativo: row.ativo,
      especial: row.tipoAdicional !== SEM_ADICIONAL,
      adicional:
        row.tipoAdicional === ADICIONAL_PROPRIO
          ? Number(row.valorAdicional.trim().replace(",", "."))
          : null,
    })),
    removidos: tamanhos
      .filter((size) => !mantidos.has(size.id))
      .map((size) => size.id),
  };
}
