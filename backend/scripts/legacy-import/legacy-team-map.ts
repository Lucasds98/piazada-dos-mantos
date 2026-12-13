/**
 * Mapeamento explícito entre as pastas antigas de
 * public/images/brasil/serie-a/{pasta} e os times do banco.
 *
 * Não deduzir por similaridade de nome: toda pasta nova precisa ser
 * adicionada aqui manualmente e revisada.
 */
export interface LegacyTeamMapping {
  /** Nome da pasta em public/images/brasil/serie-a/ */
  legacyDir: string;

  /** Team.id no banco */
  teamId: number;

  /**
   * Nome(s) de pasta usados nos caminhos de imagem de
   * src/data/brasileirao/*.js para este time, quando diferentes de legacyDir.
   */
  metadataDirs?: string[];

  /**
   * Brand.id aplicado aos produtos importados deste time.
   * Sem brandId definido, as pastas do time ficam BLOQUEADAS.
   */
  brandId?: number;
}

export const LEGACY_TEAM_MAP: LegacyTeamMapping[] = [
  // A pasta foi renomeada de athleticopr para athletico-paranaense,
  // mas src/data/brasileirao/athletico-pr.js ainda referencia athleticopr.
  // Piloto: todos os produtos importados usam Umbro (Brand 4).
  {
    legacyDir: 'athletico-paranaense',
    teamId: 1,
    metadataDirs: ['athleticopr'],
    brandId: 4,
  },
  { legacyDir: 'atleticomg', teamId: 2 },
  { legacyDir: 'bahia', teamId: 3 },
  { legacyDir: 'botafogo', teamId: 4 },
  { legacyDir: 'bragantino', teamId: 15 },
  { legacyDir: 'corinthians', teamId: 6 },
  { legacyDir: 'coritiba1', teamId: 7 },
  { legacyDir: 'cruzeiro', teamId: 8 },
  { legacyDir: 'flamengo', teamId: 9 },
  { legacyDir: 'fluminense', teamId: 10 },
  { legacyDir: 'gremio', teamId: 11 },
  { legacyDir: 'internacional', teamId: 12 },
  { legacyDir: 'palmeiras', teamId: 14 },
  { legacyDir: 'remo', teamId: 16 },
  { legacyDir: 'santos', teamId: 17 },
  { legacyDir: 'saopaulo', teamId: 18 },
  { legacyDir: 'vasco', teamId: 19 },
  { legacyDir: 'vitoria', teamId: 20 },
];
