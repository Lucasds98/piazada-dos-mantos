// Somente os campos do CreateSizeDto: o backend recusa campos extras
// (forbidNonWhitelisted). Código do fornecedor é opcional: vazio vai como
// null (no cadastro, fica sem código; na edição, limpa o código).
export function toSizePayload(size) {
  const codigoFornecedor = String(size.codigoFornecedor ?? "").trim();

  return {
    nome: String(size.nome ?? "").trim(),
    slug: String(size.slug ?? "").trim(),
    codigoFornecedor: codigoFornecedor || null,
    ordem: Number(size.ordem),
    ativo: size.ativo ?? true,
  };
}
