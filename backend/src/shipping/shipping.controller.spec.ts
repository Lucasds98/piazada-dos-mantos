import {
  INestApplication,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { UsersService } from '../users/users.service';

import { QuoteShippingService } from './services/quote-shipping.service';
import { ShippingController } from './shipping.controller';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

const USER = {
  id: 10,
  email: 'cliente@teste.local',
  perfil: PerfilUsuario.CUSTOMER,
};

/** Camada HTTP da cotação (o cálculo real está nos specs de service/banco). */
describe('POST /shipping/quote (HTTP)', () => {
  let app: INestApplication<App>;
  let token: string;
  const execute = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [ShippingController],
      providers: [
        JwtStrategy,
        { provide: QuoteShippingService, useValue: { execute } },
        {
          provide: UsersService,
          useValue: {
            // Usuário do token: ativo e com a versão de sessão do token (tv: 0)
            findById: (id: number) =>
              Promise.resolve(
                id === USER.id
                  ? { ...USER, ativo: true, tokenVersion: 0 }
                  : null,
              ),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    token = `Bearer ${moduleRef
      .get(JwtService)
      .sign({ sub: USER.id, email: USER.email, perfil: USER.perfil, tv: 0 })}`;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    execute.mockReset();
    execute.mockResolvedValue({ frete: 10 });
  });

  const quote = (body: object, auth = token) =>
    request(app.getHttpServer())
      .post('/shipping/quote')
      .set('Authorization', auth)
      .send(body);

  it('sem token → 401', async () => {
    await request(app.getHttpServer())
      .post('/shipping/quote')
      .send({ cep: '80010000' })
      .expect(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it('200 com o usuário do token e o CEP normalizado', async () => {
    await quote({ cep: '80010-000' }).expect(200);

    expect(execute).toHaveBeenCalledWith(10, '80010000', undefined);
  });

  it('endereço cadastrado (checkout) é repassado; inválido → 400', async () => {
    await quote({ cep: '80010000', enderecoId: 4 }).expect(200);
    expect(execute).toHaveBeenCalledWith(10, '80010000', 4);

    execute.mockClear();
    await quote({ cep: '80010000', enderecoId: 0 }).expect(400);
    await quote({ cep: '80010000', enderecoId: 'x' }).expect(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['sem CEP', {}],
    ['CEP curto', { cep: '8001' }],
    ['CEP com letras', { cep: 'abcdefgh' }],
  ])('%s → 400', async (_caso, body) => {
    await quote(body).expect(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['subtotal', { subtotal: 1 }],
    ['frete', { frete: 0 }],
    ['total', { total: 1 }],
    ['usuarioId', { usuarioId: 99 }],
  ])('não aceita %s enviado pelo cliente (400)', async (_campo, extra) => {
    await quote({ cep: '80010000', ...extra }).expect(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('erro de configuração vira 503 controlado (não 500)', async () => {
    execute.mockRejectedValue(
      new ServiceUnavailableException('Frete não configurado.'),
    );

    const response = await quote({ cep: '80010000' }).expect(503);

    expect(response.body).toMatchObject({ message: 'Frete não configurado.' });
  });
});
