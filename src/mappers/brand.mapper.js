export function toBrandPayload(brand) {
  return {
    nome: brand.nome,
    slug: brand.slug,
    logo: brand.logo ?? null,
    ativo: brand.ativo ?? true,
  };
}
