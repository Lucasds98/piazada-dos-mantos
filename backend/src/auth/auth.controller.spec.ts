import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import request from 'supertest';
import { App } from 'supertest/types';

import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthTokenModule } from './auth-token.module';
import { JwtStrategy } from './jwt.strategy';

// Lido pelo JwtStrategy e pelo AuthTokenModule
process.env.JWT_SECRET = 'segredo-de-teste';

const SENHA = 'Senha@123';
const NOVA = 'NovaSenha#2026';
const CREDENCIAIS_INVALIDAS = 'E-mail ou senha inválidos.';
const MENSAGEM_RECUPERACAO =
  'Se o e-mail existir em nossa base, enviaremos as instruções para recuperação de senha.';

type Row = {
  id: number;
  nome: string;
  email: string;
  senha: string | null;
  perfil: PerfilUsuario;
  ativo: boolean;
  tokenVersion: number;
  ultimoLogin: Date | null;
  updatedAt: Date;
  resetPasswordToken: string | null;
  resetPasswordExpires: Date | null;
};

const ATUALIZADO_EM = new Date('2026-10-01T12:00:00.000Z');

/** Prisma em memória: somente o que UsersService e AuthService usam. */
function createDatabase(hash: string) {
  const row = (id: number, email: string, ativo: boolean): Row => ({
    id,
    nome: `Usuário ${id}`,
    email,
    senha: hash,
    perfil: PerfilUsuario.CUSTOMER,
    ativo,
    tokenVersion: 0,
    ultimoLogin: null,
    updatedAt: ATUALIZADO_EM,
    resetPasswordToken: null,
    resetPasswordExpires: null,
  });

  const usuarios = [
    row(10, 'ativo@teste.local', true),
    row(20, 'inativo@teste.local', false),
    row(30, 'outro@teste.local', true),
  ];

  // SQL executado por $executeRaw (login e logout), para conferir que
  // ultimoLogin e tokenVersion são gravados sem passar pelo update do Prisma
  const sql: string[] = [];

  const prisma = {
    usuario: {
      findUnique: ({ where }: { where: { id?: number; email?: string } }) =>
        Promise.resolve(
          usuarios.find((u) =>
            where.id !== undefined
              ? u.id === where.id
              : u.email === where.email,
          ) ?? null,
        ),
      findFirst: ({
        where,
      }: {
        where: { AND: Array<{ resetPasswordToken: string }> };
      }) =>
        Promise.resolve(
          usuarios.find(
            (u) => u.resetPasswordToken === where.AND[0].resetPasswordToken,
          ) ?? null,
        ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: number };
          data: Partial<Omit<Row, 'tokenVersion'>> & {
            tokenVersion?: { increment: number };
          };
        }) => {
          const usuario = usuarios.find((u) => u.id === where.id)!;
          const { tokenVersion, ...campos } = data;

          // @updatedAt do Prisma
          Object.assign(usuario, campos, { updatedAt: new Date() });
          if (tokenVersion) usuario.tokenVersion += tokenVersion.increment;

          return Promise.resolve({ ...usuario });
        },
      ),
    },
    $executeRaw: jest.fn((partes: TemplateStringsArray, id: number) => {
      const texto = partes.join('?').replace(/\s+/g, ' ').trim();
      const usuario = usuarios.find((u) => u.id === id);

      sql.push(texto);
      if (usuario && texto.includes('"tokenVersion" = "tokenVersion" + 1')) {
        usuario.tokenVersion += 1;
      }
      if (usuario && texto.includes('"ultimoLogin" =')) {
        usuario.ultimoLogin = new Date();
      }

      return Promise.resolve(usuario ? 1 : 0);
    }),
  };

  return { usuarios, prisma, sql };
}

// Nunca podem sair em resposta pública
const CAMPOS_PRIVADOS = [
  'senha',
  'tokenVersion',
  'resetPasswordToken',
  'resetPasswordExpires',
];

// Simula um pedido de recuperação em aberto (campos preenchidos no banco)
const comRecuperacaoPendente = (row: Row) => {
  row.resetPasswordToken = 'hash-do-token-de-recuperacao';
  row.resetPasswordExpires = new Date(Date.now() + 60_000);
};

describe('Autenticação (/auth)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let db: ReturnType<typeof createDatabase>;
  let hash: string;
  const mail = { sendResetPasswordEmail: jest.fn() };

  const server = () => request(app.getHttpServer());
  const login = (email: string, senha = SENHA) =>
    server().post('/auth/login').send({ email, senha });
  const me = (token: string) =>
    server().get('/auth/me').set('Authorization', `Bearer ${token}`);
  const tokenDe = async (email: string) =>
    ((await login(email).expect(201)).body as { access_token: string })
      .access_token;
  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;
  const usuario = (id: number) => db.usuarios.find((u) => u.id === id)!;

  beforeAll(async () => {
    hash = await bcrypt.hash(SENHA, 4);
  });

  beforeEach(async () => {
    db = createDatabase(hash);
    mail.sendResetPasswordEmail.mockReset();

    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule, AuthTokenModule],
      controllers: [AuthController],
      providers: [
        AuthService,
        JwtStrategy,
        UsersService,
        { provide: PrismaService, useValue: db.prisma },
        { provide: MailService, useValue: mail },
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

  describe('login', () => {
    it('sucesso: token com tv, ultimoLogin gravado sem tocar em updatedAt e sem campos internos', async () => {
      comRecuperacaoPendente(usuario(10));

      const response = await login('ativo@teste.local').expect(201);
      const body = response.body as {
        access_token: string;
        usuario: Record<string, unknown>;
      };

      expect(jwt.decode(body.access_token)).toMatchObject({
        sub: 10,
        email: 'ativo@teste.local',
        perfil: 'CUSTOMER',
        tv: 0,
      });
      for (const campo of CAMPOS_PRIVADOS) {
        expect(body.usuario).not.toHaveProperty(campo);
      }
      expect(usuario(10).ultimoLogin).toBeInstanceOf(Date);
      expect(usuario(10).updatedAt).toBe(ATUALIZADO_EM);
      expect(db.prisma.usuario.update).not.toHaveBeenCalled();
      expect(db.sql).toEqual([
        'UPDATE "usuarios" SET "ultimoLogin" = (now() AT TIME ZONE \'UTC\') WHERE "id" = ?',
      ]);
    });

    it('conta inativa com a senha correta: mesma resposta de credenciais inválidas e nada gravado', async () => {
      const inativo = await login('inativo@teste.local').expect(400);
      const senhaErrada = await login('ativo@teste.local', 'Errada@123').expect(
        400,
      );
      const inexistente = await login('ninguem@teste.local').expect(400);

      expect(inativo.body).toEqual(senhaErrada.body);
      expect(inativo.body).toEqual(inexistente.body);
      expect(messageOf(inativo)).toBe(CREDENCIAIS_INVALIDAS);
      expect(usuario(20).ultimoLogin).toBeNull();
      expect(usuario(10).ultimoLogin).toBeNull();
      expect(db.sql).toEqual([]);
    });
  });

  describe('validação do JWT', () => {
    it('token atual → 200 em /auth/me, sem campos internos', async () => {
      comRecuperacaoPendente(usuario(10));

      const response = await me(await tokenDe('ativo@teste.local')).expect(200);
      const { usuario: dados } = response.body as {
        usuario: Record<string, unknown>;
      };

      expect(dados).toMatchObject({ id: 10, email: 'ativo@teste.local' });
      for (const campo of CAMPOS_PRIVADOS) {
        expect(dados).not.toHaveProperty(campo);
      }
    });

    it('token antigo, sem tv → 401', async () => {
      const antigo = jwt.sign({
        sub: 10,
        email: 'ativo@teste.local',
        perfil: 'CUSTOMER',
      });

      await me(antigo).expect(401);
    });

    it('tv diferente da versão atual → 401', async () => {
      const token = await tokenDe('ativo@teste.local');

      usuario(10).tokenVersion = 3;

      await me(token).expect(401);
    });

    it('usuário desativado depois do login → 401', async () => {
      const token = await tokenDe('ativo@teste.local');

      usuario(10).ativo = false;

      await me(token).expect(401);
    });

    it('usuário inexistente → 401', async () => {
      await me(jwt.sign({ sub: 999, email: 'x@teste.local', tv: 0 })).expect(
        401,
      );
    });

    it('o usuário vem do sub, não do e-mail do token', async () => {
      const token = jwt.sign({ sub: 30, email: 'ativo@teste.local', tv: 0 });
      const response = await me(token).expect(200);

      expect(response.body).toMatchObject({ usuario: { id: 30 } });
    });
  });

  describe('logout', () => {
    it('encerra todas as sessões do usuário, sem tocar em updatedAt', async () => {
      const sessaoA = await tokenDe('ativo@teste.local');
      const sessaoB = await tokenDe('ativo@teste.local');
      const outro = await tokenDe('outro@teste.local');

      const response = await server()
        .post('/auth/logout')
        .set('Authorization', `Bearer ${sessaoA}`)
        .expect(200);

      expect(response.body).toEqual({ message: 'Sessão encerrada.' });
      expect(usuario(10).tokenVersion).toBe(1);
      expect(usuario(10).updatedAt).toBe(ATUALIZADO_EM);
      expect(db.prisma.usuario.update).not.toHaveBeenCalled();
      await me(sessaoA).expect(401);
      await me(sessaoB).expect(401);
      // Outro usuário continua conectado
      await me(outro).expect(200);
      // Novo login volta a funcionar, com a versão nova
      expect(jwt.decode(await tokenDe('ativo@teste.local'))).toMatchObject({
        tv: 1,
      });
    });

    it('sem token → 401 e nada muda', async () => {
      await server().post('/auth/logout').expect(401);

      expect(usuario(10).tokenVersion).toBe(0);
    });
  });

  describe('recuperação de senha', () => {
    it('conta ativa: grava o token e envia o e-mail', async () => {
      const response = await server()
        .post('/auth/forgot-password')
        .send({ email: 'ativo@teste.local' })
        .expect(201);

      expect(messageOf(response)).toBe(MENSAGEM_RECUPERACAO);
      expect(mail.sendResetPasswordEmail).toHaveBeenCalledTimes(1);
      expect(usuario(10).resetPasswordToken).not.toBeNull();
    });

    it('conta inativa: resposta idêntica à de e-mail inexistente, sem token e sem e-mail', async () => {
      const inativo = await server()
        .post('/auth/forgot-password')
        .send({ email: 'inativo@teste.local' })
        .expect(201);
      const inexistente = await server()
        .post('/auth/forgot-password')
        .send({ email: 'ninguem@teste.local' })
        .expect(201);

      expect(inativo.body).toEqual(inexistente.body);
      expect(messageOf(inativo)).toBe(MENSAGEM_RECUPERACAO);
      expect(mail.sendResetPasswordEmail).not.toHaveBeenCalled();
      expect(usuario(20).resetPasswordToken).toBeNull();
    });

    const comToken = (id: number) => {
      const token = `token-${id}`;

      Object.assign(usuario(id), {
        resetPasswordToken: createHash('sha256').update(token).digest('hex'),
        resetPasswordExpires: new Date(Date.now() + 60_000),
      });

      return token;
    };

    it('redefinição: troca a senha e encerra todas as sessões abertas', async () => {
      const sessao = await tokenDe('ativo@teste.local');
      const token = comToken(10);

      await server()
        .post('/auth/reset-password')
        .send({ token, password: NOVA })
        .expect(201);

      expect(usuario(10).tokenVersion).toBe(1);
      expect(usuario(10).resetPasswordToken).toBeNull();
      expect(await bcrypt.compare(NOVA, usuario(10).senha!)).toBe(true);
      await me(sessao).expect(401);
      await login('ativo@teste.local', NOVA).expect(201);
    });

    it('conta desativada depois do pedido: token inválido e a senha não muda', async () => {
      const token = comToken(20);

      const response = await server()
        .post('/auth/reset-password')
        .send({ token, password: NOVA })
        .expect(400);

      expect(messageOf(response)).toBe('Token de recuperação inválido.');
      expect(usuario(20).senha).toBe(hash);
      expect(usuario(20).tokenVersion).toBe(0);
    });
  });
});
