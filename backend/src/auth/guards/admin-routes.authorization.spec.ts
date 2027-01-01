import { HttpStatus, INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../jwt.strategy';
import { UsersService } from '../../users/users.service';

import { BrandController } from '../../brand/brand.controller';
import { CategoryController } from '../../category/category.controller';
import { CountryController } from '../../country/country.controller';
import { OrderNotificationController } from '../../order-notification/order-notification.controller';
import { LeagueController } from '../../league/league.controller';
import { ProductController } from '../../product/product.controller';
import { ProductVariantController } from '../../product/product-variant.controller';
import { SettingsController } from '../../settings/settings.controller';
import { SizeController } from '../../size/size.controller';
import { SportsController } from '../../sports/sports.controller';
import { AdminTeamController } from '../../team/admin-team.controller';
import { TeamController } from '../../team/team.controller';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

type User = { id: number; email: string; perfil: PerfilUsuario };

const USERS: Record<string, User> = {
  'admin@teste.local': {
    id: 1,
    email: 'admin@teste.local',
    perfil: PerfilUsuario.ADMIN,
  },
  'cliente@teste.local': {
    id: 2,
    email: 'cliente@teste.local',
    perfil: PerfilUsuario.CUSTOMER,
  },
};

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

// [grupo, método, rota] — operações administrativas (escrita e leituras internas)
const ADMIN_ROUTES: [string, Method, string][] = [
  ['Produtos', 'post', '/products'],
  ['Produtos', 'patch', '/products/6'],
  ['Produtos', 'delete', '/products/6'],
  ['Produtos (imagens)', 'post', '/products/6/images'],
  ['Patches', 'post', '/products/6/variants/7/patches'],
  ['Patches', 'patch', '/products/6/variants/7/patches/2'],
  ['Patches', 'delete', '/products/6/variants/7/patches/2'],
  ['Fotos de variante', 'post', '/products/6/variants/7/photos'],
  ['Fotos de variante', 'delete', '/products/6/variants/7/photos/3'],
  ['Tamanhos (catálogo)', 'post', '/sizes'],
  ['Tamanhos (catálogo)', 'patch', '/sizes/1'],
  ['Tamanhos (catálogo)', 'delete', '/sizes/1'],
  ['Tamanhos (grades)', 'get', '/sizes/grades'],
  ['Tamanhos (grades)', 'put', '/sizes/grades/INFANTIL'],
  // Configurações internas: só ADMIN lê (a loja recebe valores já calculados)
  ['Configurações (leitura)', 'get', '/settings/PERSONALIZACAO_PRECO'],
  ['Categorias', 'post', '/categories'],
  ['Categorias', 'patch', '/categories/1'],
  ['Categorias', 'delete', '/categories/1'],
  ['Times', 'post', '/teams'],
  ['Times', 'patch', '/teams/1'],
  ['Times', 'delete', '/teams/1'],
  ['Times (listagem do admin)', 'get', '/admin/teams'],
  ['Ligas', 'post', '/leagues'],
  ['Ligas', 'patch', '/leagues/1'],
  ['Ligas', 'delete', '/leagues/1'],
  ['Países', 'post', '/countries'],
  ['Países', 'patch', '/countries/1'],
  ['Países', 'delete', '/countries/1'],
  ['Esportes', 'post', '/sports'],
  ['Esportes', 'patch', '/sports/1'],
  ['Esportes', 'delete', '/sports/1'],
  ['Marcas', 'post', '/brands'],
  ['Marcas', 'patch', '/brands/1'],
  ['Marcas', 'delete', '/brands/1'],
  ['Avisos de encomenda', 'get', '/orders/5/aviso-encomenda'],
  ['Avisos de encomenda', 'post', '/orders/5/aviso-encomenda/reenvio'],
];

// Leituras usadas pela loja/admin que devem continuar públicas
const PUBLIC_GETS = [
  '/products',
  '/products?teamId=1',
  '/products/6',
  '/products/6/variants/7/patches',
  '/products/6/variants/7/photos',
  '/sizes',
  '/sizes/1',
  '/categories',
  '/categories/1',
  '/teams',
  '/teams/1',
  '/leagues',
  '/leagues/1',
  '/countries',
  '/countries/1',
  '/sports',
  '/sports/1',
  '/brands',
  '/brands/1',
];

describe('Autorização ADMIN das operações administrativas', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let customerToken: string;
  let unknownUserToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [
        ProductController,
        ProductVariantController,
        SizeController,
        SettingsController,
        CategoryController,
        TeamController,
        AdminTeamController,
        LeagueController,
        CountryController,
        SportsController,
        BrandController,
        OrderNotificationController,
      ],
      providers: [
        JwtStrategy,
        {
          provide: UsersService,
          useValue: {
            // Usuário do token: ativo e com a versão de sessão do token (tv: 0)
            findById: (id: number) => {
              const user = Object.values(USERS).find((u) => u.id === id);

              return Promise.resolve(
                user ? { ...user, ativo: true, tokenVersion: 0 } : null,
              );
            },
          },
        },
      ],
    })
      // Services simulados: o teste cobre somente autenticação/autorização
      .useMocker(() => {
        const ok = () => Promise.resolve({ ok: true });
        return {
          execute: jest.fn(ok),
          findAll: jest.fn(() => Promise.resolve([])),
          findAdminPage: jest.fn(ok),
          findOne: jest.fn(ok),
          findByKey: jest.fn(ok),
          // ImageUploadService (interceptor de upload): R2 "configurado"
          assertAvailable: jest.fn(),
          create: jest.fn(ok),
          update: jest.fn(ok),
          remove: jest.fn(ok),
        };
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    const jwt = moduleRef.get(JwtService);
    const sign = (user: User) =>
      jwt.sign({ sub: user.id, email: user.email, perfil: user.perfil, tv: 0 });

    adminToken = sign(USERS['admin@teste.local']);
    customerToken = sign(USERS['cliente@teste.local']);
    unknownUserToken = sign({
      id: 99,
      email: 'inexistente@teste.local',
      perfil: PerfilUsuario.ADMIN,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe.each(ADMIN_ROUTES)('%s — %s %s', (_group, method, url) => {
    it('401 sem token', async () => {
      await request(app.getHttpServer())[method](url).expect(401);
    });

    it('401 com token inválido', async () => {
      await request(app.getHttpServer())
        [method](url)
        .set('Authorization', 'Bearer token-invalido')
        .expect(401);
    });

    it('401 com token de usuário inexistente', async () => {
      await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${unknownUserToken}`)
        .expect(401);
    });

    it('403 para CUSTOMER', async () => {
      const response = await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);

      expect((response.body as { message: string }).message).toBe(
        'Acesso restrito a administradores.',
      );
    });

    it('ADMIN passa pela autorização', async () => {
      const response = await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${adminToken}`);

      // Upload legado de imagens do produto: desativado (410) depois da
      // autorização; as demais rotas respondem com o mock (200/201)
      const esperado =
        url === '/products/6/images' ? [HttpStatus.GONE] : [200, 201];

      expect(esperado).toContain(response.status);
    });
  });

  // Escrita genérica (qualquer chave, texto livre) descontinuada: a edição
  // validada é PATCH /admin/settings. A autorização continua igual.
  describe.each([
    ['post', '/settings'],
    ['patch', '/settings/PERSONALIZACAO_PRECO'],
  ] as const)('Configurações (descontinuado) — %s %s', (method, url) => {
    it('401 sem token', async () => {
      await request(app.getHttpServer())[method](url).expect(401);
    });

    it('403 para CUSTOMER', async () => {
      await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);
    });

    it('410 para ADMIN, indicando o endpoint validado', async () => {
      const response = await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ chave: 'QUALQUER', valor: 'x' })
        .expect(410);

      expect(response.body).toMatchObject({
        code: 'ENDPOINT_DESCONTINUADO',
        message: expect.stringContaining('/api/admin/settings') as string,
      });
    });
  });

  it('GET /settings/:chave — chave fora da lista conhecida → 404 (mesmo para ADMIN)', async () => {
    await request(app.getHttpServer())
      .get('/settings/JWT_SECRET')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('GET /settings/:chave — sem token → 401 (nem chaves desconhecidas são reveladas)', async () => {
    await request(app.getHttpServer()).get('/settings/JWT_SECRET').expect(401);
  });

  it.each(PUBLIC_GETS)('GET %s continua público', async (url) => {
    await request(app.getHttpServer()).get(url).expect(200);
  });

  it('calculate-price (loja) continua público', async () => {
    await request(app.getHttpServer())
      .post('/products/6/variants/7/calculate-price')
      .send({ productSizeId: 1 })
      .expect(201);
  });
});
