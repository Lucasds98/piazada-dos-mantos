export function toCountryPayload(country) {
  return {
    nome: country.nome,
    codigo: country.codigo?.toUpperCase(),
    slug: country.slug,
    bandeira: country.bandeira ?? null,
    ativo: country.ativo ?? true,
  };
}
