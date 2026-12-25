import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';

import { AdminTeamController } from './admin-team.controller';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste-times';

/* ------------------------------------------------------------------ */
/* Banco em memória (sem PostgreSQL): só o que findMany/count usam     */
/* ------------------------------------------------------------------ */

type Sport = { id: number; nome: string };
type Country = { id: number; nome: string };
type League = { id: number; nome: string; sportId: number; countryId: number };
type Team = {
  id: number;
  nome: string;
  slug: string;
  logo: string;
  leagueId: number;
  countryId: number;
  ativo: boolean;
};

type Where = {
  nome?: { contains: string; mode: string };
  countryId?: number;
  leagueId?: number;
  league?: { sportId: number };
};

const SPORTS: Sport[] = [
  { id: 1, nome: 'Futebol' },
  { id: 2, nome: 'Basquete' },
];
const COUNTRIES: Country[] = [
  { id: 10, nome: 'Brasil' },
  { id: 20, nome: 'Argentina' },
];
const LEAGUES: League[] = [
  { id: 100, nome: 'Série A', sportId: 1, countryId: 10 },
  { id: 200, nome: 'Liga Profesional', sportId: 1, countryId: 20 },
  { id: 300, nome: 'NBB', sportId: 2, countryId: 10 },
];

function team(
  id: number,
  nome: string,
  leagueId: number,
  countryId: number,
): Team {
  return {
    id,
    nome,
    slug: `slug-${id}`,
    logo: '',
    leagueId,
    countryId,
    ativo: true,
  };
}

const TEAMS: Team[] = [
  team(1, 'Flamengo', 100, 10),
  team(2, 'Palmeiras', 100, 10),
  team(3, 'Atlético-MG', 100, 10),
  team(4, 'Boca Juniors', 200, 20),
  team(5, 'River Plate', 200, 20),
  team(6, 'Flamengo', 300, 10), // basquete, mesmo nome do de futebol
  team(7, 'Franca', 300, 10),
  team(8, 'Bahia', 100, 10),
];

function matches(t: Team, where: Where) {
  if (where.nome) {
    const termo = where.nome.contains.toLocaleLowerCase('pt-BR');
    const insensitive = where.nome.mode === 'insensitive';
    const nome = insensitive ? t.nome.toLocaleLowerCase('pt-BR') : t.nome;
    if (!nome.includes(insensitive ? termo : where.nome.contains)) {
      return false;
    }
  }
  if (where.countryId !== undefined && t.countryId !== where.countryId) {
    return false;
  }
  if (where.leagueId !== undefined && t.leagueId !== where.leagueId) {
    return false;
  }
  if (where.league) {
    const league = LEAGUES.find((l) => l.id === t.leagueId);
    if (league?.sportId !== where.league.sportId) return false;
  }
  return true;
}

function createPrisma(teams: Team[]) {
  const withRelations = (t: Team) => {
    const league = LEAGUES.find((l) => l.id === t.leagueId)!;
    return {
      ...t,
      league: { ...league, sport: SPORTS.find((s) => s.id === league.sportId) },
      country: COUNTRIES.find((c) => c.id === t.countryId),
    };
  };

  return {
    team: {
      findMany: jest.fn(
        ({
          where = {},
          orderBy,
          skip,
          take,
        }: {
          where?: Where;
          orderBy?: unknown;
          skip?: number;
          take?: number;
        }) => {
          let rows = teams.filter((t) => matches(t, where));
          if (Array.isArray(orderBy)) {
            rows = [...rows].sort(
              (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id - b.id,
            );
          } else {
            rows = [...rows].sort((a, b) =>
              a.nome.localeCompare(b.nome, 'pt-BR'),
            );
          }
          if (skip !== undefined) rows = rows.slice(skip);
          if (take !== undefined) rows = rows.slice(0, take);
          return Promise.resolve(rows.map(withRelations));
        },
      ),
      count: jest.fn(({ where = {} }: { where?: Where }) =>
        Promise.resolve(teams.filter((t) => matches(t, where)).length),
      ),
    },
  };
}

/* ------------------------------------------------------------------ */

type Page = {
  items: Array<Team & { league: { nome: string }; country: Country }>;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const USERS = {
  admin: { id: 1, email: 'admin@teste.local', perfil: PerfilUsuario.ADMIN },
  cliente: {
    id: 2,
    email: 'cliente@teste.local',
    perfil: PerfilUsuario.CUSTOMER,
  },
};

describe('GET /admin/teams (listagem paginada do admin)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof createPrisma>;
  let adminToken: string;
  let clienteToken: string;

  async function montar(teams: Team[] = TEAMS) {
    prisma = createPrisma(teams);

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [TeamController, AdminTeamController],
      providers: [
        JwtStrategy,
        TeamService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: UsersService,
          useValue: {
            findById: (id: number) => {
              const user = Object.values(USERS).find((u) => u.id === id);
              return Promise.resolve(
                user ? { ...user, ativo: true, tokenVersion: 0 } : null,
              );
            },
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    // Mesmo pipe global do main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    const jwt = moduleRef.get(JwtService);
    const sign = (u: (typeof USERS)[keyof typeof USERS]) =>
      jwt.sign({ sub: u.id, email: u.email, perfil: u.perfil, tv: 0 });
    adminToken = sign(USERS.admin);
    clienteToken = sign(USERS.cliente);
  }

  const listar = (query = '') =>
    request(app.getHttpServer())
      .get(`/admin/teams${query}`)
      .set('Authorization', `Bearer ${adminToken}`);

  const pagina = async (query = '', status = 200) =>
    (await listar(query).expect(status)).body as Page;

  const nomes = (body: Page) => body.items.map((t) => `${t.nome}#${t.id}`);

  beforeEach(() => montar());

  afterEach(async () => {
    await app.close();
  });

  describe('autorização', () => {
    it('sem token → 401', async () => {
      await request(app.getHttpServer()).get('/admin/teams').expect(401);
    });

    it('CUSTOMER → 403', async () => {
      await request(app.getHttpServer())
        .get('/admin/teams')
        .set('Authorization', `Bearer ${clienteToken}`)
        .expect(403);
    });

    it('ADMIN → 200', async () => {
      await listar().expect(200);
    });
  });

  describe('paginação e ordenação', () => {
    it('padrão: página 1, 10 por página, formato { items, total, page, limit, totalPages }', async () => {
      const body = await pagina();
      const page = body;

      expect(page).toMatchObject({
        total: 8,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
      expect(page.items).toHaveLength(8);
      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 10 }),
      );
    });

    it('ordem alfabética estável: nome e depois id', async () => {
      const body = await pagina();

      expect(nomes(body)).toEqual([
        'Atlético-MG#3',
        'Bahia#8',
        'Boca Juniors#4',
        'Flamengo#1',
        'Flamengo#6',
        'Franca#7',
        'Palmeiras#2',
        'River Plate#5',
      ]);
      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: [{ nome: 'asc' }, { id: 'asc' }] }),
      );
    });

    it('25 times com 10 por página: páginas 1, 2 e 3 (5 itens)', async () => {
      await app.close();
      const muitos = Array.from({ length: 25 }, (_, i) =>
        team(i + 1, `Time ${String(i + 1).padStart(2, '0')}`, 100, 10),
      );
      await montar(muitos);

      const p1 = (await listar('?page=1&limit=10').expect(200)).body as Page;
      const p2 = (await listar('?page=2&limit=10').expect(200)).body as Page;
      const p3 = (await listar('?page=3&limit=10').expect(200)).body as Page;

      expect(p1.items.map((t) => t.nome)[0]).toBe('Time 01');
      expect(p2.items.map((t) => t.nome)[0]).toBe('Time 11');
      expect(p3.items).toHaveLength(5);
      expect(p3).toMatchObject({ total: 25, page: 3, totalPages: 3 });
    });

    it.each([10, 20, 50])('limit=%i aceito', async (limit) => {
      const body = await pagina(`?limit=${limit}`);
      expect(body.limit).toBe(limit);
    });

    it('página além do fim: lista vazia, total e totalPages preservados', async () => {
      const body = await pagina('?page=5&limit=10');
      expect(body).toMatchObject({ items: [], total: 8, totalPages: 1 });
    });

    it('sem resultados: totalPages = 1', async () => {
      const body = await pagina('?search=inexistente');
      expect(body).toMatchObject({ items: [], total: 0, totalPages: 1 });
    });

    it('inclui liga, esporte da liga e país', async () => {
      const body = await pagina('?search=boca');
      expect(body.items[0]).toMatchObject({
        nome: 'Boca Juniors',
        league: { nome: 'Liga Profesional', sport: { nome: 'Futebol' } },
        country: { nome: 'Argentina' },
      });
    });
  });

  describe('busca e filtros combinados (E)', () => {
    it('busca sem diferenciar maiúsculas e minúsculas', async () => {
      const body = await pagina('?search=FLA');
      expect(nomes(body)).toEqual(['Flamengo#1', 'Flamengo#6']);
      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { nome: { contains: 'FLA', mode: 'insensitive' } },
        }),
      );
    });

    it('busca só com espaços é ignorada', async () => {
      const body = await pagina('?search=%20%20');
      expect(body.total).toBe(8);
    });

    it('país', async () => {
      const body = await pagina('?countryId=20');
      expect(nomes(body)).toEqual(['Boca Juniors#4', 'River Plate#5']);
    });

    it('esporte (pela liga do time)', async () => {
      const body = await pagina('?sportId=2');
      expect(nomes(body)).toEqual(['Flamengo#6', 'Franca#7']);
      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { league: { sportId: 2 } } }),
      );
    });

    it('liga', async () => {
      const body = await pagina('?leagueId=100');
      expect(body.total).toBe(4);
    });

    it('país + esporte + liga + busca juntos', async () => {
      const body = await pagina(
        '?countryId=10&sportId=1&leagueId=100&search=fla',
      );

      expect(nomes(body)).toEqual(['Flamengo#1']);
      expect(prisma.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            nome: { contains: 'fla', mode: 'insensitive' },
            countryId: 10,
            leagueId: 100,
            league: { sportId: 1 },
          },
        }),
      );
      // count usa o mesmo filtro da página (total coerente)
      expect(prisma.team.count.mock.calls[0][0].where).toEqual(
        prisma.team.findMany.mock.calls[0][0].where,
      );
    });

    it('combinação sem interseção (liga de outro esporte) → vazio', async () => {
      const body = await pagina('?sportId=2&leagueId=100');
      expect(body).toMatchObject({ items: [], total: 0 });
    });
  });

  describe('validação dos parâmetros', () => {
    it.each([
      ['?limit=15', 'Quantidade por página inválida (10, 20 ou 50).'],
      ['?limit=100', 'Quantidade por página inválida (10, 20 ou 50).'],
      ['?page=0', 'Página inválida.'],
      ['?page=abc', 'Página inválida.'],
      ['?countryId=abc', 'País inválido.'],
      ['?sportId=0', 'Esporte inválido.'],
      ['?leagueId=-1', 'Liga inválida.'],
      [
        `?search=${'a'.repeat(101)}`,
        'A busca deve ter no máximo 100 caracteres.',
      ],
    ])('%s → 400', async (query, mensagem) => {
      const body = (await listar(query).expect(400)).body as {
        message: string[];
      };
      expect(body.message).toContain(mensagem);
      expect(prisma.team.findMany).not.toHaveBeenCalled();
    });

    it('parâmetro desconhecido → 400 (forbidNonWhitelisted)', async () => {
      await listar('?ordem=desc').expect(400);
    });
  });

  describe('retrocompatibilidade', () => {
    it('GET /teams público continua sem autenticação e devolvendo a lista completa (array)', async () => {
      const body = (
        await request(app.getHttpServer()).get('/teams').expect(200)
      ).body as Team[];

      expect(Array.isArray(body)).toBe(true);
      expect(body.length).toBe(8);
      expect(prisma.team.findMany).toHaveBeenCalledWith({
        include: { league: true, country: true },
        orderBy: { nome: 'asc' },
      });
    });
  });
});
