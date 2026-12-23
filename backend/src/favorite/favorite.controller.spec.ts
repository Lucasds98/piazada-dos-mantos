import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario, Prisma } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';

import { FavoriteController } from './favorite.controller';
import { CreateFavoriteService } from './services/create-favorite.service';
import { DeleteFavoriteService } from './services/delete-favorite.service';
import { FindFavoriteService } from './services/find-favorite.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

type User = { id: number; email: string; perfil: PerfilUsuario };

const USERS: Record<string, User> = {
  'cliente@teste.local': {
    id: 10,
    email: 'cliente@teste.local',
    perfil: PerfilUsuario.CUSTOMER,
  },
  'admin@teste.local': {
    id: 20,
    email: 'admin@teste.local',
    perfil: PerfilUsuario.ADMIN,
  },
  'outro@teste.local': {
    id: 30,
    email: 'outro@teste.local',
    perfil: PerfilUsuario.CUSTOMER,
  },
};

type ProductRow = { id: number; nome: string; deletedAt: Date | null };
type FavoriteRow = {
  id: number;
  usuarioId: number;
  productId: number;
  createdAt: Date;
};

type FavoriteWhere = {
  usuarioId?: number;
  productId?: number;
  product?: { deletedAt: null };
  usuarioId_productId?: { usuarioId: number; productId: number };
};

/**
 * Prisma em memória: implementa apenas o que os services de favoritos usam,
 * respeitando a constraint única (usuarioId, productId).
 */
function createInMemoryPrisma() {
  const db = {
    products: [] as ProductRow[],
    favorites: [] as FavoriteRow[],
    nextId: 1,
  };

  const productOf = (favorite: FavoriteRow) => {
    const product = db.products.find((item) => item.id === favorite.productId);

    return { ...product, images: [], category: null, team: null, season: null };
  };

  const withProduct = (favorite: FavoriteRow) => ({
    ...favorite,
    product: productOf(favorite),
  });

  const matches = (favorite: FavoriteRow, where: FavoriteWhere) => {
    const pair = where.usuarioId_productId;

    if (pair) {
      return (
        favorite.usuarioId === pair.usuarioId &&
        favorite.productId === pair.productId
      );
    }
    if (where.usuarioId !== undefined && favorite.usuarioId !== where.usuarioId)
      return false;
    if (where.productId !== undefined && favorite.productId !== where.productId)
      return false;
    if (where.product && productOf(favorite).deletedAt !== null) return false;

    return true;
  };

  const prisma = {
    product: {
      findFirst: jest.fn(
        ({ where }: { where: { id: number; deletedAt: null } }) => {
          const product = db.products.find(
            (item) => item.id === where.id && item.deletedAt === null,
          );

          return Promise.resolve(product ? { id: product.id } : null);
        },
      ),
    },
    favorite: {
      findMany: jest.fn(({ where }: { where: FavoriteWhere }) =>
        Promise.resolve(
          db.favorites
            .filter((favorite) => matches(favorite, where))
            .map(withProduct),
        ),
      ),
      findUnique: jest.fn(({ where }: { where: FavoriteWhere }) => {
        const favorite = db.favorites.find((item) => matches(item, where));

        return Promise.resolve(favorite ? withProduct(favorite) : null);
      }),
      findUniqueOrThrow: jest.fn(({ where }: { where: FavoriteWhere }) => {
        const favorite = db.favorites.find((item) => matches(item, where));

        return favorite
          ? Promise.resolve(withProduct(favorite))
          : Promise.reject(new Error('not found'));
      }),
      create: jest.fn(
        ({ data }: { data: { usuarioId: number; productId: number } }) => {
          const duplicated = db.favorites.some(
            (item) =>
              item.usuarioId === data.usuarioId &&
              item.productId === data.productId,
          );

          if (duplicated) {
            return Promise.reject(
              new Prisma.PrismaClientKnownRequestError('Unique constraint', {
                code: 'P2002',
                clientVersion: 'test',
              }),
            );
          }

          const favorite = { id: db.nextId++, createdAt: new Date(), ...data };

          db.favorites.push(favorite);

          return Promise.resolve(withProduct(favorite));
        },
      ),
      deleteMany: jest.fn(({ where }: { where: FavoriteWhere }) => {
        const before = db.favorites.length;

        db.favorites = db.favorites.filter((item) => !matches(item, where));

        return Promise.resolve({ count: before - db.favorites.length });
      }),
    },
  };

  return { db, prisma };
}

type FavoriteBody = { id: number; productId: number; product: ProductRow };

describe('Favoritos (/favorites)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let store: ReturnType<typeof createInMemoryPrisma>;

  const token = (email: string) => {
    const user = USERS[email];

    return `Bearer ${jwt.sign({ sub: user.id, email, perfil: user.perfil, tv: 0 })}`;
  };

  const CLIENTE = 'cliente@teste.local';
  const ADMIN = 'admin@teste.local';
  const OUTRO = 'outro@teste.local';

  const server = () => request(app.getHttpServer());

  beforeEach(async () => {
    store = createInMemoryPrisma();

    store.db.products.push(
      { id: 1, nome: 'Camisa 1', deletedAt: null },
      { id: 2, nome: 'Camisa 2', deletedAt: null },
      { id: 3, nome: 'Camisa excluída', deletedAt: new Date() },
    );

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [FavoriteController],
      providers: [
        JwtStrategy,
        FindFavoriteService,
        CreateFavoriteService,
        DeleteFavoriteService,
        { provide: PrismaService, useValue: store.prisma },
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

    jwt = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('sem autenticação', () => {
    it('GET sem token → 401', async () => {
      await server().get('/favorites').expect(401);
    });

    it('POST sem token → 401', async () => {
      await server().post('/favorites').send({ productId: 1 }).expect(401);
      expect(store.db.favorites).toHaveLength(0);
    });

    it('DELETE sem token → 401', async () => {
      store.db.favorites.push({
        id: 1,
        usuarioId: 10,
        productId: 1,
        createdAt: new Date(),
      });

      await server().delete('/favorites/1').expect(401);
      expect(store.db.favorites).toHaveLength(1);
    });

    it('token inválido → 401', async () => {
      await server()
        .get('/favorites')
        .set('Authorization', 'Bearer invalido')
        .expect(401);
    });
  });

  describe.each([
    ['CUSTOMER', CLIENTE],
    ['ADMIN', ADMIN],
  ])('usuário %s', (_perfil, email) => {
    const userId = () => USERS[email].id;

    it('POST cria o favorito com o usuário do token', async () => {
      const response = await server()
        .post('/favorites')
        .set('Authorization', token(email))
        .send({ productId: 1 })
        .expect(201);

      const body = response.body as {
        created: boolean;
        favorite: FavoriteBody;
      };

      expect(body.created).toBe(true);
      expect(body.favorite.productId).toBe(1);
      expect(body.favorite.product.nome).toBe('Camisa 1');
      expect(store.db.favorites).toEqual([
        expect.objectContaining({ usuarioId: userId(), productId: 1 }),
      ]);
    });

    it('POST ignora usuarioId enviado pelo cliente (rejeitado pelo DTO)', async () => {
      await server()
        .post('/favorites')
        .set('Authorization', token(email))
        .send({ productId: 1, usuarioId: 30 })
        .expect(400);

      expect(store.db.favorites).toHaveLength(0);
    });

    it('POST é idempotente: não cria duplicado', async () => {
      const auth = token(email);

      await server()
        .post('/favorites')
        .set('Authorization', auth)
        .send({ productId: 1 });
      const response = await server()
        .post('/favorites')
        .set('Authorization', auth)
        .send({ productId: 1 })
        .expect(201);

      expect((response.body as { created: boolean }).created).toBe(false);
      expect(store.db.favorites).toHaveLength(1);
    });

    it('POST de produto inexistente → 404', async () => {
      await server()
        .post('/favorites')
        .set('Authorization', token(email))
        .send({ productId: 999 })
        .expect(404);
      expect(store.db.favorites).toHaveLength(0);
    });

    it('POST de produto excluído (soft delete) → 404', async () => {
      await server()
        .post('/favorites')
        .set('Authorization', token(email))
        .send({ productId: 3 })
        .expect(404);
      expect(store.db.favorites).toHaveLength(0);
    });

    it('POST com productId inválido → 400', async () => {
      await server()
        .post('/favorites')
        .set('Authorization', token(email))
        .send({ productId: 'abc' })
        .expect(400);
    });

    it('GET lista só os favoritos do usuário e ignora produto excluído', async () => {
      store.db.favorites.push(
        { id: 1, usuarioId: userId(), productId: 1, createdAt: new Date() },
        // produto excluído depois de favoritado
        { id: 2, usuarioId: userId(), productId: 3, createdAt: new Date() },
        // favorito de outro usuário
        { id: 3, usuarioId: 30, productId: 2, createdAt: new Date() },
      );

      const response = await server()
        .get('/favorites')
        .set('Authorization', token(email))
        .expect(200);

      const body = response.body as FavoriteBody[];

      expect(body.map((item) => item.productId)).toEqual([1]);
      expect(body[0].product.nome).toBe('Camisa 1');
    });

    it('DELETE remove somente o favorito do usuário autenticado', async () => {
      store.db.favorites.push(
        { id: 1, usuarioId: userId(), productId: 1, createdAt: new Date() },
        { id: 2, usuarioId: 30, productId: 1, createdAt: new Date() },
      );

      const response = await server()
        .delete('/favorites/1')
        .set('Authorization', token(email))
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        productId: 1,
        removed: true,
      });
      expect(store.db.favorites).toEqual([
        expect.objectContaining({ usuarioId: 30, productId: 1 }),
      ]);
    });

    it('DELETE repetido não gera erro', async () => {
      const response = await server()
        .delete('/favorites/1')
        .set('Authorization', token(email))
        .expect(200);

      expect((response.body as { removed: boolean }).removed).toBe(false);
    });
  });

  it('um usuário não remove o favorito de outro', async () => {
    store.db.favorites.push({
      id: 1,
      usuarioId: USERS[CLIENTE].id,
      productId: 2,
      createdAt: new Date(),
    });

    await server()
      .delete('/favorites/2')
      .set('Authorization', token(OUTRO))
      .expect(200);

    expect(store.db.favorites).toHaveLength(1);

    const response = await server()
      .get('/favorites')
      .set('Authorization', token(OUTRO))
      .expect(200);

    expect(response.body).toEqual([]);
  });

  it('POST simultâneo: a constraint única devolve o favorito existente', async () => {
    store.db.favorites.push({
      id: 7,
      usuarioId: USERS[CLIENTE].id,
      productId: 1,
      createdAt: new Date(),
    });
    // Simula a corrida: a checagem prévia não encontra, mas o create esbarra na constraint
    store.prisma.favorite.findUnique.mockResolvedValueOnce(null);

    const response = await server()
      .post('/favorites')
      .set('Authorization', token(CLIENTE))
      .send({ productId: 1 })
      .expect(201);

    const body = response.body as { created: boolean; favorite: FavoriteBody };

    expect(body.created).toBe(false);
    expect(body.favorite.id).toBe(7);
    expect(store.db.favorites).toHaveLength(1);
  });
});
