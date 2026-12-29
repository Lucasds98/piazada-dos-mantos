// Converte a resposta da API (relações como objetos) para os valores do
// formulário (relações como IDs)
export function toProductFormValues(product) {
  return {
    nome: product.nome ?? "",
    slug: product.slug ?? "",
    descricao: product.descricao ?? "",
    descricaoCurta: product.descricaoCurta ?? "",
    sku: product.sku ?? "",
    folder: product.folder ?? "",

    ativo: product.ativo ?? true,
    destaque: product.destaque ?? false,
    lancamento: product.lancamento ?? false,

    metaTitle: product.metaTitle ?? "",
    metaDescription: product.metaDescription ?? "",
    searchKeywords: product.searchKeywords ?? "",

    brandId: product.brand?.id ?? "",
    categoryId: product.category?.id ?? "",
    teamId: product.team?.id ?? "",

    seasonId: product.season?.id ?? null,
    competitionId: product.competition?.id ?? null,
    supplierId: product.supplier?.id ?? null,
  };
}

export function toProductPayload(product) {
  return {
    nome: product.nome,
    slug: product.slug,
    descricao: product.descricao ?? null,
    descricaoCurta: product.descricaoCurta ?? null,
    sku: product.sku ?? null,
    folder: product.folder.trim(),

    brandId: product.brandId,
    categoryId: product.categoryId,
    teamId: product.teamId,

    seasonId: product.seasonId ?? null,
    competitionId: product.competitionId ?? null,
    supplierId: product.supplierId ?? null,

    metaTitle: product.metaTitle ?? null,
    metaDescription: product.metaDescription ?? null,
    searchKeywords: product.searchKeywords ?? null,

    destaque: product.destaque ?? false,
    lancamento: product.lancamento ?? false,
    ativo: product.ativo ?? true,
  };
}
