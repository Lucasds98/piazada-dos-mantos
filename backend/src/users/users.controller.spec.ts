import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario, ProviderUsuario } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { AuthTokenService } from '../auth/auth-token.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

const SENHA_ATUAL = 'Senha@123';
const NOVA_SENHA = 'NovaSenha#2026';

type Row = {
  id: number;
  nome: string;
  email: string;
  senha: string | null;
  telefone: string | null;
  cpf: string | null;
  perfil: PerfilUsuario;
  provider: ProviderUsuario;
  createdAt: Date;
  resetPasswordToken: string | null;
  resetPasswordExpires: Date | null;
  ativo: boolean;
  tokenVersion: number;
};

/** Prisma em memória: somente o que o UsersService usa. */
function createDatabase(hash: string) {
  const usuarios: Row[] = [
    {
      id: 10,
      nome: 'Cliente A',
      email: 'a@teste.local',
      senha: hash,
      telefone: null,
      cpf: null,
      perfil: PerfilUsuario.CUSTOMER,
      provider: ProviderUsuario.LOCAL,
      createdAt: new Date('2026-10-01T12:00:00Z'),
      resetPasswordToken: 'hash-de-reset-pendente',
      resetPasswordExpires: new Date('2030-01-01T00:00:00Z'),
      ativo: true,
      tokenVersion: 0,
    },
    {
      id: 20,
      nome: 'Cliente B',
      email: 'b@teste.local',
      senha: hash,
      telefone: '41988887777',
      cpf: '52998224725',
      perfil: PerfilUsuario.CUSTOMER,
      provider: ProviderUsuario.LOCAL,
      createdAt: new Date('2026-10-02T12:00:00Z'),
      resetPasswordToken: null,
      resetPasswordExpires: null,
      ativo: true,
      tokenVersion: 0,
    },
    {
      id: 30,
      nome: 'Cliente Google',
      email: 'g@teste.local',
      senha: null,
      telefone: null,
      cpf: null,
      perfil: PerfilUsuario.CUSTOMER,
      provider: ProviderUsuario.GOOGLE,
      createdAt: new Date('2026-10-03T12:00:00Z'),
      resetPasswordToken: null,
      resetPasswordExpires: null,
      ativo: true,
      tokenVersion: 0,
    },
  ];

  const pick = (row: Row, select?: Record<string, boolean>) =>
    select
      ? Object.fromEntries(
          Object.keys(select).map((key) => [key, row[key as keyof Row]]),
        )
      : { ...row };

  const prisma = {
    usuario: {
      findUnique: ({
        where,
        select,
      }: {
        where: { id?: number; email?: string };
        select?: Record<string, boolean>;
      }) => {
        const row = usuarios.find((u) =>
          where.id !== undefined ? u.id === where.id : u.email === where.email,
        );

        return Promise.resolve(row ? pick(row, select) : null);
      },
      update: ({
        where,
        data,
        select,
      }: {
        where: { id: number };
        data: Partial<Omit<Row, 'tokenVersion'>> & {
          tokenVersion?: { increment: number };
        };
        select?: Record<string, boolean>;
      }) => {
        const row = usuarios.find((u) => u.id === where.id)!;
        const { tokenVersion, ...campos } = data;

        Object.assign(row, campos);
        if (tokenVersion) row.tokenVersion += tokenVersion.increment;

        return Promise.resolve(pick(row, select));
      },
    },
  };

  return { usuarios, prisma };
}

describe('Minha Conta (/users/me)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let db: ReturnType<typeof createDatabase>;
  let hashInicial: string;

  const tokenOf = (id: number) => {
    const user = db.usuarios.find((u) => u.id === id)!;

    return `Bearer ${jwt.sign({ sub: user.id, email: user.email, perfil: user.perfil, tv: user.tokenVersion })}`;
  };

  const server = () => request(app.getHttpServer());
  const get = (id: number) =>
    server().get('/users/me').set('Authorization', tokenOf(id));
  const patch = (id: number, body: object) =>
    server().patch('/users/me').set('Authorization', tokenOf(id)).send(body);
  const patchSenha = (id: number, body: object) =>
    server()
      .patch('/users/me/senha')
      .set('Authorization', tokenOf(id))
      .send(body);

  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;

  beforeAll(async () => {
    hashInicial = await bcrypt.hash(SENHA_ATUAL, 4);
  });

  beforeEach(async () => {
    db = createDatabase(hashInicial);

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [UsersController],
      providers: [
        JwtStrategy,
        UsersService,
        AuthTokenService,
        { provide: PrismaService, useValue: db.prisma },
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

  describe('autenticação', () => {
    it.each([
      ['get', '/users/me'],
      ['patch', '/users/me'],
      ['patch', '/users/me/senha'],
    ] as const)('%s %s sem token → 401', async (method, url) => {
      await server()[method](url).expect(401);
    });

    it('token inválido → 401', async () => {
      await server()
        .get('/users/me')
        .set('Authorization', 'Bearer token-invalido')
        .expect(401);
    });
  });

  describe('GET /users/me', () => {
    it('devolve só o próprio perfil, sem senha nem token de recuperação', async () => {
      const body = (await get(10).expect(200)).body as Record<string, unknown>;

      expect(body).toEqual({
        id: 10,
        nome: 'Cliente A',
        email: 'a@teste.local',
        telefone: null,
        cpf: null,
        perfil: 'CUSTOMER',
        provider: 'LOCAL',
        createdAt: '2026-10-01T12:00:00.000Z',
      });
      expect(body).not.toHaveProperty('senha');
      expect(body).not.toHaveProperty('resetPasswordToken');
      expect(body).not.toHaveProperty('resetPasswordExpires');
    });

    it('cada token vê somente o próprio usuário', async () => {
      expect((await get(20).expect(200)).body).toMatchObject({
        id: 20,
        email: 'b@teste.local',
        cpf: '52998224725',
      });
    });
  });

  describe('PATCH /users/me', () => {
    it('atualiza nome, telefone e CPF (com máscara) do próprio usuário', async () => {
      const body = (
        await patch(10, {
          nome: '  Lucas Cliente ',
          telefone: '(41) 99999-8888',
          cpf: '529.982.247-25',
        }).expect(200)
      ).body as Record<string, unknown>;

      expect(body).toMatchObject({
        id: 10,
        nome: 'Lucas Cliente',
        telefone: '41999998888',
        cpf: '52998224725',
      });
      expect(body).not.toHaveProperty('senha');
      // Outro usuário intacto
      expect(db.usuarios[1]).toMatchObject({
        nome: 'Cliente B',
        telefone: '41988887777',
      });
    });

    it('telefone/CPF vazios removem o dado', async () => {
      const body = (await patch(20, { telefone: '', cpf: '' }).expect(200))
        .body as Record<string, unknown>;

      expect(body).toMatchObject({ telefone: null, cpf: null });
    });

    it.each([
      ['nome vazio', { nome: '   ' }, 'Informe o nome.'],
      ['nome nulo', { nome: null }, 'Informe o nome.'],
      [
        'telefone inválido',
        { telefone: '1234' },
        'Telefone inválido. Informe DDD + número.',
      ],
      ['CPF inválido', { cpf: '111.111.111-11' }, 'CPF inválido.'],
    ])('%s → 400', async (_, body, message) => {
      const response = await patch(10, body).expect(400);

      expect(messageOf(response)).toContain(message);
      expect(db.usuarios[0].nome).toBe('Cliente A');
    });

    it.each([
      ['perfil (não vira ADMIN)', { perfil: 'ADMIN' }],
      ['e-mail', { email: 'novo@teste.local' }],
      ['senha', { senha: 'Qualquer@1' }],
      ['id de outro usuário', { id: 20 }],
      ['usuarioId', { usuarioId: 20 }],
      ['provider', { provider: 'GOOGLE' }],
    ])('não aceita %s no corpo → 400 e nada muda', async (_, body) => {
      await patch(10, { nome: 'Hacker', ...body }).expect(400);

      expect(db.usuarios[0]).toMatchObject({
        nome: 'Cliente A',
        email: 'a@teste.local',
        perfil: 'CUSTOMER',
        provider: 'LOCAL',
      });
      expect(db.usuarios[1].nome).toBe('Cliente B');
    });
  });

  describe('PATCH /users/me/senha', () => {
    const valido = {
      senhaAtual: SENHA_ATUAL,
      novaSenha: NOVA_SENHA,
      confirmacaoSenha: NOVA_SENHA,
    };

    it('troca a senha: grava hash (nunca texto puro) e invalida o reset pendente', async () => {
      const response = await patchSenha(10, valido).expect(200);

      expect(response.body).toEqual({
        message: 'Senha alterada com sucesso.',
        access_token: expect.any(String) as string,
      });
      const row = db.usuarios[0];
      expect(row.senha).not.toBe(NOVA_SENHA);
      expect(row.senha).toMatch(/^\$2[aby]\$/);
      expect(await bcrypt.compare(NOVA_SENHA, row.senha!)).toBe(true);
      expect(row.resetPasswordToken).toBeNull();
      expect(row.resetPasswordExpires).toBeNull();
      // Outro usuário intacto
      expect(db.usuarios[1].senha).toBe(hashInicial);
    });

    it('encerra as outras sessões e devolve um token novo que mantém a atual', async () => {
      const tokenAntigo = tokenOf(10);

      const response = await server()
        .patch('/users/me/senha')
        .set('Authorization', tokenAntigo)
        .send(valido)
        .expect(200);
      const { access_token } = response.body as { access_token: string };

      expect(db.usuarios[0].tokenVersion).toBe(1);
      expect(jwt.decode(access_token)).toMatchObject({ sub: 10, tv: 1 });
      await server()
        .get('/users/me')
        .set('Authorization', tokenAntigo)
        .expect(401);
      await server()
        .get('/users/me')
        .set('Authorization', `Bearer ${access_token}`)
        .expect(200);
      // Outro usuário não é afetado
      expect(db.usuarios[1].tokenVersion).toBe(0);
    });

    it('senha atual incorreta → 400 (não 401) e nada muda', async () => {
      const response = await patchSenha(10, {
        ...valido,
        senhaAtual: 'Errada@123',
      }).expect(400);

      expect(messageOf(response)).toBe('A senha atual está incorreta.');
      expect(db.usuarios[0].senha).toBe(hashInicial);
      expect(db.usuarios[0].tokenVersion).toBe(0);
    });

    it('confirmação diferente → 400', async () => {
      const response = await patchSenha(10, {
        ...valido,
        confirmacaoSenha: 'Outra#2026x',
      }).expect(400);

      expect(messageOf(response)).toBe(
        'A confirmação não confere com a nova senha.',
      );
      expect(db.usuarios[0].senha).toBe(hashInicial);
    });

    it('nova senha igual à atual → 400', async () => {
      const response = await patchSenha(10, {
        ...valido,
        novaSenha: SENHA_ATUAL,
        confirmacaoSenha: SENHA_ATUAL,
      }).expect(400);

      expect(messageOf(response)).toBe(
        'A nova senha deve ser diferente da senha atual.',
      );
    });

    it.each([
      ['curta', 'Ab#1', 'A senha deve possuir pelo menos 8 caracteres.'],
      [
        'sem caractere especial',
        'SemEspecial123',
        'A senha deve conter pelo menos uma letra maiúscula, uma letra minúscula, um número e um caractere especial.',
      ],
    ])('nova senha %s → 400 com a regra do cadastro', async (_, nova, msg) => {
      const response = await patchSenha(10, {
        ...valido,
        novaSenha: nova,
        confirmacaoSenha: nova,
      }).expect(400);

      expect(messageOf(response)).toContain(msg);
    });

    it('conta sem senha local (login social) → 400 orientando a recuperação', async () => {
      const response = await patchSenha(30, valido).expect(400);

      expect(messageOf(response)).toMatch(/Esqueci minha senha/);
    });

    it('não aceita campos extras (ex.: id de outro usuário) → 400', async () => {
      await patchSenha(10, { ...valido, usuarioId: 20 }).expect(400);

      expect(db.usuarios[1].senha).toBe(hashInicial);
    });
  });
});
