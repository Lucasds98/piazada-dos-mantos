import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { UsersService } from '../users/users.service';
import { ProductVariantSizeController } from '../product-variant-size/product-variant-size.controller';
import { ProductVariantController } from './product-variant.controller';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

const USERS: Record<string, { id: number; email: string; perfil: string }> = {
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

describe('Autorização das rotas de escrita de variantes', () => {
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
      controllers: [ProductVariantController, ProductVariantSizeController],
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
      // Services dos controllers simulados: o teste cobre só os guards
      .useMocker(() => ({
        execute: jest.fn().mockResolvedValue({ ok: true }),
        findAll: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue({ ok: true }),
        // ImageUploadService (interceptor de upload): R2 "configurado"
        assertAvailable: jest.fn(),
      }))
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    const jwt = moduleRef.get(JwtService);
    const sign = (user: { id: number; email: string; perfil: string }) =>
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

  const writeRoutes: [string, 'post' | 'patch' | 'delete', string][] = [
    ['criar variante', 'post', '/products/6/variants'],
    ['editar variante', 'patch', '/products/6/variants/7'],
    ['excluir variante', 'delete', '/products/6/variants/7'],
    ['adicionar tamanho', 'post', '/products/6/variants/7/sizes'],
    ['editar tamanho/estoque', 'patch', '/products/6/variants/7/sizes/3'],
    ['remover tamanho', 'delete', '/products/6/variants/7/sizes/3'],
    ['enviar imagens', 'post', '/products/6/variants/7/images'],
    [
      'definir imagem principal',
      'patch',
      '/products/6/variants/7/images/1/principal',
    ],
    ['remover imagem', 'delete', '/products/6/variants/7/images/1'],
  ];

  describe.each(writeRoutes)('%s (%s %s)', (_label, method, url) => {
    it('401 sem autenticação', async () => {
      await request(app.getHttpServer())[method](url).expect(401);
    });

    it('401 com token de usuário inexistente', async () => {
      await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${unknownUserToken}`)
        .expect(401);
    });

    it('403 para usuário autenticado sem perfil ADMIN', async () => {
      const response = await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);

      expect((response.body as { message: string }).message).toBe(
        'Acesso restrito a administradores.',
      );
    });

    it('permitido para ADMIN', async () => {
      const response = await request(app.getHttpServer())
        [method](url)
        .set('Authorization', `Bearer ${adminToken}`);

      expect([200, 201]).toContain(response.status);
    });
  });

  it('leitura continua pública (GET sem token)', async () => {
    await request(app.getHttpServer()).get('/products/6/variants').expect(200);
    await request(app.getHttpServer())
      .get('/products/6/variants/7/sizes')
      .expect(200);
  });
});
