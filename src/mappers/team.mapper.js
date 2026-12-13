export function toTeamPayload(team) {
  return {
    nome: team.nome,
    slug: team.slug,
    leagueId: team.leagueId,
    countryId: team.countryId,
    logo: team.logo ?? null,
    ativo: team.ativo ?? true,
  };
}
