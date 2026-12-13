export function toLeaguePayload(league) {
  return {
    nome: league.nome,
    slug: league.slug,
    countryId: league.countryId,
    sportId: league.sportId,
    logo: league.logo ?? null,
    ativo: league.ativo ?? true,
  };
}
