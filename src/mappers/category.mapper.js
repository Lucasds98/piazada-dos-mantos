export function toCategoryPayload(category) {
  return {
    nome: category.nome,
    slug: category.slug,
    descricao: category.descricao ?? null,
    imagem: category.imagem ?? null,
    ativo: category.ativo ?? true,
  };
}
