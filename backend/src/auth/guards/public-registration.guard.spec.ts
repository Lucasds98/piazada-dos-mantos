import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';
import {
  CADASTRO_DESATIVADO,
  CADASTRO_PUBLICO_ENV,
  cadastroPublicoAtivo,
} from './public-registration.guard';

const CADASTRO_VALIDO = {
  nome: 'Cliente Novo',
  email: 'novo@teste.local',
  senha: 'Senha@123',
};

describe('cadastroPublicoAtivo', () => {
  it('fica desligado sem a variável ou com qualquer valor diferente de true', () => {
    expect(cadastroPublicoAtivo({})).toBe(false);
    expect(cadastroPublicoAtivo({ [CADASTRO_PUBLICO_ENV]: '' })).toBe(false);
    expect(cadastroPublicoAtivo({ [CADASTRO_PUBLICO_ENV]: 'false' })).toBe(
      false,
    );
    expect(cadastroPublicoAtivo({ [CADASTRO_PUBLICO_ENV]: '1' })).toBe(false);
    expect(cadastroPublicoAtivo({ [CADASTRO_PUBLICO_ENV]: 'sim' })).toBe(false);
  });

  it('liga somente com true (sem diferenciar maiúsculas e espaços)', () => {
    expect(cadastroPublicoAtivo({ [CADASTRO_PUBLICO_ENV]: 'true' })).toBe(true);
    expect(cadastroPublicoAtivo({ [CADASTRO_PUBLICO_ENV]: ' TRUE ' })).toBe(
      true,
    );
  });
});

describe('POST /auth/register com o cadastro público desativado', () => {
  let app: INestApplication<App>;
  const original = process.env[CADASTRO_PUBLICO_ENV];

  const authService = {
    register: jest.fn(() => Promise.resolve({ id: 1 })),
    login: jest.fn(() => Promise.resolve({ access_token: 'token' })),
    forgotPassword: jest.fn(() => Promise.resolve({ message: 'ok' })),
    resetPassword: jest.fn(() => Promise.resolve({ message: 'ok' })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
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
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env[CADASTRO_PUBLICO_ENV];
  });

  afterEach(() => {
    if (original === undefined) delete process.env[CADASTRO_PUBLICO_ENV];
    else process.env[CADASTRO_PUBLICO_ENV] = original;
  });

  it('recusa com 403 sem chamar o service (nenhum usuário criado)', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send(CADASTRO_VALIDO)
      .expect(403);

    expect(res.body).toEqual({
      statusCode: 403,
      error: 'Forbidden',
      message: CADASTRO_DESATIVADO,
    });
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('recusa antes da validação: corpo inválido não revela regras do formulário', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'invalido', perfil: 'ADMIN', extra: true })
      .expect(403);

    expect(res.body).toMatchObject({ message: CADASTRO_DESATIVADO });
    expect(authService.register).not.toHaveBeenCalled();
  });

  it.each(['false', '1', 'TRUE-NAO'])(
    'continua desativado com %s',
    async (valor) => {
      process.env[CADASTRO_PUBLICO_ENV] = valor;

      await request(app.getHttpServer())
        .post('/auth/register')
        .send(CADASTRO_VALIDO)
        .expect(403);

      expect(authService.register).not.toHaveBeenCalled();
    },
  );

  it('reativado com CADASTRO_PUBLICO_ATIVO=true, segue para o service', async () => {
    process.env[CADASTRO_PUBLICO_ENV] = 'true';

    await request(app.getHttpServer())
      .post('/auth/register')
      .send(CADASTRO_VALIDO)
      .expect(201);

    expect(authService.register).toHaveBeenCalledWith(CADASTRO_VALIDO);
  });

  it('login e recuperação de senha continuam disponíveis', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@teste.local', senha: 'Senha@123' })
      .expect(201);
    expect(authService.login).toHaveBeenCalledWith(
      'admin@teste.local',
      'Senha@123',
    );

    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'admin@teste.local' })
      .expect(201);
    expect(authService.forgotPassword).toHaveBeenCalledWith(
      'admin@teste.local',
    );

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: 'token-de-teste', password: 'NovaSenha#2026' })
      .expect(201);
    expect(authService.resetPassword).toHaveBeenCalledWith(
      'token-de-teste',
      'NovaSenha#2026',
    );
  });
});
