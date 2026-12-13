// Fixtures de teste no formato das respostas de GET /sports, GET /teams,
// GET /countries, GET /leagues e GET /products (ProductMapper). Usadas
// somente pelos testes (*.test.jsx).

const country = { id: 1, nome: "Brasil", slug: "brasil", ativo: true };

const league = {
  id: 1,
  nome: "Brasileirão Série A",
  slug: "brasileirao-serie-a",
  ativo: true,
  sportId: 1,
  countryId: 1,
  deletedAt: null,
};

// Segundo país/liga, para os testes não dependerem do Brasileirão
const argentina = {
  id: 2,
  nome: "Argentina",
  slug: "argentina",
  ativo: true,
};

const ligaArgentina = {
  id: 2,
  nome: "Liga Profesional",
  slug: "liga-profesional",
  ativo: true,
  sportId: 1,
  countryId: 2,
  deletedAt: null,
};

export const sports = [
  { id: 1, nome: "Futebol", slug: "futebol", ativo: true },
];

export const teams = [
  {
    id: 1,
    nome: "Athletico Paranaense",
    slug: "athletico-paranaense",
    ativo: true,
    deletedAt: null,
    leagueId: 1,
    countryId: 1,
    league,
    country,
  },
  {
    id: 9,
    nome: "Flamengo",
    slug: "flamengo",
    ativo: true,
    deletedAt: null,
    leagueId: 1,
    countryId: 1,
    league,
    country,
  },
  {
    id: 20,
    nome: "Boca Juniors",
    slug: "boca-juniors",
    ativo: true,
    deletedAt: null,
    leagueId: 2,
    countryId: 2,
    league: ligaArgentina,
    country: argentina,
  },
];

export const countries = [
  { ...country, deletedAt: null },
  { ...argentina, deletedAt: null },
];

// Formato de GET /brands
export const brands = [
  {
    id: 4,
    nome: "Umbro",
    slug: "umbro",
    logo: "https://cdn.exemplo.test/brands/umbro.png",
    ativo: true,
    deletedAt: null,
  },
  {
    id: 2,
    nome: "Nike",
    slug: "nike",
    logo: "https://cdn.exemplo.test/brands/nike.png",
    ativo: true,
    deletedAt: null,
  },
  {
    id: 7,
    nome: "Penalty",
    slug: "penalty",
    logo: null,
    ativo: true,
    deletedAt: null,
  },
  {
    id: 9,
    nome: "Marca Inativa",
    slug: "marca-inativa",
    logo: null,
    ativo: false,
    deletedAt: null,
  },
];

export const leagues = [
  { ...league, country },
  { ...ligaArgentina, country: argentina },
];

export function buildProduct({
  id,
  nome,
  lancamento = false,
  ativo = true,
  semImagem = false,
  preco = null,
  brand = null,
  teamId = 1,
  category = { id: 1, nome: "Camisas", slug: "camisas" },
  createdAt = "2026-10-01T00:00:00.000Z",
}) {
  const team = teams.find((item) => item.id === teamId);

  return {
    id,
    nome,
    slug: `produto-${id}`,
    folder: `pasta-${id}`,
    ativo,
    destaque: false,
    lancamento,
    brand,
    category,
    season: null,
    team: {
      id: team.id,
      nome: team.nome,
      slug: team.slug,
      leagueId: team.leagueId,
      countryId: team.countryId,
      ativo: team.ativo,
      deletedAt: null,
      league: { ...team.league, country: team.country },
    },
    images: [],
    variants: semImagem
      ? []
      : [
          {
            id: id * 10,
            preco,
            images: [{ url: `/images/variants/${id}/00.jpg` }],
          },
        ],
    createdAt,
    deletedAt: null,
  };
}
