import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario, Prisma, ProviderUsuario } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuthTokenService } from '../auth/auth-token.service';

import { AdminUsersController } from './admin-users.controller';
import { FindAdminUserService } from './services/find-admin-user.service';
import { FindAdminUsersService } from './services/find-admin-users.service';
import { UpdateAdminUserService } from './services/update-admin-user.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

type Row = {
  id: number;
  nome: string;
  email: string;
  senha: string | null;
  telefone: string | null;
  cpf: string | null;
  perfil: PerfilUsuario;
  provider: ProviderUsuario;
  ativo: boolean;
  createdAt: Date;
  updatedAt: Date;
  resetPasswordToken: string | null;
  resetPasswordExpires: Date | null;
  tokenVersion: number;
};

type Contains = { contains: string; mode?: 'insensitive' };
type Where = {
  id?: number;
  email?: string;
  perfil?: PerfilUsuario;
  ativo?: boolean;
  updatedAt?: Date;
  OR?: Array<Partial<Record<'nome' | 'email' | 'cpf', Contains>>>;
};
type Select = Record<string, boolean | { select: Record<string, boolean> }>;

const ADMIN = 1;
const CLIENTE_A = 10;
const CLIENTE_B = 20;

const row = (data: Partial<Row> & Pick<Row, 'id' | 'nome' | 'email'>): Row => ({
  senha: '$2b$10$hash-que-nunca-pode-vazar',
  telefone: null,
  cpf: null,
  perfil: PerfilUsuario.CUSTOMER,
  provider: ProviderUsuario.LOCAL,
  ativo: true,
  createdAt: new Date('2026-10-01T12:00:00Z'),
  updatedAt: new Date('2026-10-01T12:00:00Z'),
  resetPasswordToken: 'token-de-reset-secreto',
  resetPasswordExpires: new Date('2030-01-01T00:00:00Z'),
  tokenVersion: 0,
  ...data,
});

/** Prisma em memória: somente o que os services usam. */
function createDatabase() {
  const usuarios: Row[] = [
    row({
      id: ADMIN,
      nome: 'Admin Loja',
      email: 'admin@teste.local',
      perfil: PerfilUsuario.ADMIN,
      createdAt: new Date('2026-09-01T12:00:00Z'),
    }),
    row({
      id: CLIENTE_A,
      nome: 'Ana Souza',
      email: 'ana@teste.local',
      cpf: '52998224725',
      telefone: '41999998888',
      createdAt: new Date('2026-10-02T12:00:00Z'),
      updatedAt: new Date('2026-10-05T10:00:00.123Z'),
    }),
    row({
      id: CLIENTE_B,
      nome: 'Bruno Lima',
      email: 'bruno@teste.local',
      ativo: false,
      provider: ProviderUsuario.GOOGLE,
      senha: null,
      createdAt: new Date('2026-10-03T12:00:00Z'),
    }),
  ];

  const enderecos = [
    {
      id: 1,
      usuarioId: CLIENTE_A,
      apelido: 'Casa',
      destinatario: 'Ana Souza',
      cpf: null,
      telefone: null,
      cep: '80010000',
      cepFormatado: '80010-000',
      endereco: 'Rua XV de Novembro',
      numero: '100',
      complemento: null,
      bairro: 'Centro',
      cidade: 'Curitiba',
      estado: 'PR',
      pais: 'Brasil',
      principal: true,
      createdAt: new Date('2026-10-02T12:00:00Z'),
      updatedAt: new Date('2026-10-02T12:00:00Z'),
    },
    {
      id: 2,
      usuarioId: CLIENTE_B,
      apelido: 'Outro cliente',
      destinatario: 'Bruno Lima',
      cpf: null,
      telefone: null,
      cep: '01001000',
      cepFormatado: '01001-000',
      endereco: 'Praça da Sé',
      numero: '1',
      complemento: null,
      bairro: 'Sé',
      cidade: 'São Paulo',
      estado: 'SP',
      pais: 'Brasil',
      principal: true,
      createdAt: new Date('2026-10-03T12:00:00Z'),
      updatedAt: new Date('2026-10-03T12:00:00Z'),
    },
  ];

  const pedidos = [
    {
      id: 500,
      usuarioId: CLIENTE_A,
      codigo: 'PZM-20261005-ABCD',
      status: 'PENDING',
      subtotal: new Prisma.Decimal(199.9),
      desconto: new Prisma.Decimal(0),
      frete: new Prisma.Decimal(0),
      total: new Prisma.Decimal(199.9),
      itens: [],
      historico: [],
      acompanhamento: [],
      pagamento: null,
      entregaCidade: 'Curitiba',
      entregaEstado: 'PR',
      codigoAcompanhamento: 'PIAZADA#0001',
      codigoRastreio: null,
      transportadora: null,
      createdAt: new Date('2026-10-05T12:00:00Z'),
      usuario: { id: CLIENTE_A, nome: 'Ana Souza', email: 'ana@teste.local' },
    },
  ];

  const pick = (usuario: Row, select?: Select): Record<string, unknown> => {
    if (!select) return { ...usuario };

    return Object.fromEntries(
      Object.keys(select).map((key): [string, unknown] => {
        if (key === '_count') {
          return [
            key,
            {
              pedidos: pedidos.filter((p) => p.usuarioId === usuario.id).length,
              favoritos: usuario.id === CLIENTE_A ? 3 : 0,
            },
          ];
        }

        return [key, usuario[key as keyof Row]];
      }),
    );
  };

  const matches = (usuario: Row, where: Where = {}) => {
    if (where.id !== undefined && usuario.id !== where.id) return false;
    if (where.email !== undefined && usuario.email !== where.email)
      return false;
    if (where.perfil && usuario.perfil !== where.perfil) return false;
    if (where.ativo !== undefined && usuario.ativo !== where.ativo)
      return false;
    if (
      where.updatedAt &&
      usuario.updatedAt.getTime() !== where.updatedAt.getTime()
    )
      return false;

    if (where.OR) {
      return where.OR.some((condicao) =>
        Object.entries(condicao).some(([campo, filtro]) => {
          const valor = usuario[campo as 'nome' | 'email' | 'cpf'] ?? '';

          return filtro.mode === 'insensitive'
            ? valor.toLowerCase().includes(filtro.contains.toLowerCase())
            : valor.includes(filtro.contains);
        }),
      );
    }

    return true;
  };

  const prisma = {
    usuario: {
      findUnique: jest.fn(
        ({ where, select }: { where: Where; select?: Select }) => {
          const found = usuarios.find((u) => matches(u, where));

          return Promise.resolve(found ? pick(found, select) : null);
        },
      ),
      findMany: jest.fn(
        ({
          where,
          select,
          skip = 0,
          take,
        }: {
          where: Where;
          select: Select;
          skip?: number;
          take?: number;
        }) => {
          const lista = usuarios
            .filter((u) => matches(u, where))
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(skip, take === undefined ? undefined : skip + take);

          return Promise.resolve(lista.map((u) => pick(u, select)));
        },
      ),
      count: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(usuarios.filter((u) => matches(u, where)).length),
      ),
      updateMany: jest.fn(
        ({ where, data }: { where: Where; data: Partial<Row> }) => {
          const alvo = usuarios.filter((u) => matches(u, where));

          alvo.forEach((u) =>
            Object.assign(u, data, { updatedAt: new Date() }),
          );

          return Promise.resolve({ count: alvo.length });
        },
      ),
    },
    address: {
      findMany: jest.fn(({ where }: { where: { usuarioId: number } }) =>
        Promise.resolve(
          enderecos.filter((e) => e.usuarioId === where.usuarioId),
        ),
      ),
    },
    order: {
      findMany: jest.fn(({ where }: { where: { usuarioId: number } }) =>
        Promise.resolve(pedidos.filter((p) => p.usuarioId === where.usuarioId)),
      ),
    },
  };

  return { usuarios, prisma };
}

describe('Gestão de usuários (/admin/users)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let db: ReturnType<typeof createDatabase>;

  const tokenOf = (id: number) => {
    const user = db.usuarios.find((u) => u.id === id)!;

    return `Bearer ${jwt.sign({ sub: user.id, email: user.email, perfil: user.perfil, tv: user.tokenVersion })}`;
  };

  const server = () => request(app.getHttpServer());
  const list = (query = '', as = ADMIN) =>
    server().get(`/admin/users${query}`).set('Authorization', tokenOf(as));
  const detail = (id: number, as = ADMIN) =>
    server().get(`/admin/users/${id}`).set('Authorization', tokenOf(as));
  const patch = (id: number, body: object, as = ADMIN) =>
    server()
      .patch(`/admin/users/${id}`)
      .set('Authorization', tokenOf(as))
      .send(body);

  const versao = (id: number) =>
    db.usuarios.find((u) => u.id === id)!.updatedAt.toISOString();
  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;
  const bodyOf = <T>(response: request.Response) => response.body as T;

  beforeEach(async () => {
    db = createDatabase();

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [AdminUsersController],
      providers: [
        JwtStrategy,
        UsersService,
        AuthTokenService,
        FindAdminUsersService,
        FindAdminUserService,
        UpdateAdminUserService,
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

  describe('autorização (validada no backend)', () => {
    it.each([
      ['get', '/admin/users'],
      ['get', `/admin/users/${CLIENTE_A}`],
      ['patch', `/admin/users/${CLIENTE_A}`],
    ] as const)('%s %s sem token → 401', async (method, url) => {
      await server()[method](url).expect(401);
    });

    it('CUSTOMER → 403 em listar, detalhar e editar (inclusive a si mesmo)', async () => {
      await list('', CLIENTE_A).expect(403);
      await detail(CLIENTE_B, CLIENTE_A).expect(403);
      await detail(CLIENTE_A, CLIENTE_A).expect(403);

      const response = await patch(
        CLIENTE_A,
        { nome: 'Hack', updatedAt: versao(CLIENTE_A) },
        CLIENTE_A,
      ).expect(403);

      expect(messageOf(response)).toBe('Acesso restrito a administradores.');
      expect(db.prisma.usuario.updateMany).not.toHaveBeenCalled();
    });

    it('o perfil vem do banco, não do token: token com perfil ADMIN de um CUSTOMER → 403', async () => {
      const cliente = db.usuarios.find((u) => u.id === CLIENTE_A)!;
      const forjado = jwt.sign({
        sub: cliente.id,
        email: cliente.email,
        perfil: PerfilUsuario.ADMIN,
        tv: cliente.tokenVersion,
      });

      await server()
        .get('/admin/users')
        .set('Authorization', `Bearer ${forjado}`)
        .expect(403);
    });
  });

  describe('listagem', () => {
    type Lista = {
      items: Array<Record<string, unknown>>;
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };

    it('pagina, ordena do mais recente e nunca expõe senha ou tokens', async () => {
      const response = await list('?page=1&limit=2').expect(200);
      const body = bodyOf<Lista>(response);

      expect(body).toMatchObject({
        total: 3,
        page: 1,
        limit: 2,
        totalPages: 2,
      });
      expect(body.items.map((u) => u.id)).toEqual([CLIENTE_B, CLIENTE_A]);
      expect(body.items[1]).toMatchObject({
        nome: 'Ana Souza',
        email: 'ana@teste.local',
        telefone: '41999998888',
        perfil: 'CUSTOMER',
        ativo: true,
        pedidos: 1,
      });

      for (const item of body.items) {
        expect(Object.keys(item).sort()).toEqual(
          [
            'id',
            'nome',
            'email',
            'telefone',
            'cpf',
            'perfil',
            'provider',
            'ativo',
            'createdAt',
            'updatedAt',
            'pedidos',
          ].sort(),
        );
      }

      const pagina2 = bodyOf<Lista>(await list('?page=2&limit=2').expect(200));
      expect(pagina2.items.map((u) => u.id)).toEqual([ADMIN]);
    });

    it('padrão: página 1 com 20 por página', async () => {
      await list().expect(200);

      expect(db.prisma.usuario.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 }),
      );
    });

    it.each([
      ['nome (sem diferenciar maiúsculas)', 'ANA', [CLIENTE_A]],
      ['e-mail', 'bruno@', [CLIENTE_B]],
      ['CPF com máscara', '529.982.247', [CLIENTE_A]],
      ['CPF só dígitos', '82247', [CLIENTE_A]],
    ])('busca por %s', async (_, busca, ids) => {
      const body = bodyOf<Lista>(
        await list(`?busca=${encodeURIComponent(busca)}`).expect(200),
      );

      expect(body.items.map((u) => u.id)).toEqual(ids);
      expect(body.total).toBe(ids.length);
    });

    it('filtros por perfil e situação', async () => {
      const admins = bodyOf<Lista>(await list('?perfil=ADMIN').expect(200));
      expect(admins.items.map((u) => u.id)).toEqual([ADMIN]);

      const inativos = bodyOf<Lista>(
        await list('?situacao=inativo').expect(200),
      );
      expect(inativos.items.map((u) => u.id)).toEqual([CLIENTE_B]);

      const clientesAtivos = bodyOf<Lista>(
        await list('?perfil=CUSTOMER&situacao=ativo').expect(200),
      );
      expect(clientesAtivos.items.map((u) => u.id)).toEqual([CLIENTE_A]);
    });

    it('lista vazia', async () => {
      const body = bodyOf<Lista>(await list('?busca=ninguem').expect(200));

      expect(body).toMatchObject({ items: [], total: 0, totalPages: 1 });
    });

    it.each([
      '?page=0',
      '?page=abc',
      '?limit=51',
      '?limit=0',
      '?perfil=ROOT',
      '?situacao=bloqueado',
      '?ordenarPor=senha',
    ])('parâmetro inválido %s → 400', async (query) => {
      await list(query).expect(400);
    });
  });

  describe('detalhe', () => {
    it('dados pessoais, endereços e pedidos do usuário pedido (sem senha/tokens)', async () => {
      const response = await detail(CLIENTE_A).expect(200);
      const body = bodyOf<Record<string, unknown>>(response);

      expect(body).toMatchObject({
        id: CLIENTE_A,
        nome: 'Ana Souza',
        cpf: '52998224725',
        favoritos: 3,
        pedidos: {
          total: 1,
          recentes: [
            expect.objectContaining({
              id: 500,
              codigo: 'PZM-20261005-ABCD',
              total: 199.9,
            }),
          ],
        },
      });
      expect(
        (body.enderecos as Array<{ id: number }>).map((e) => e.id),
      ).toEqual([1]);

      const texto = JSON.stringify(body);
      expect(texto).not.toContain('senha');
      expect(texto).not.toContain('hash-que-nunca-pode-vazar');
      expect(texto).not.toContain('token-de-reset-secreto');
      expect(texto).not.toContain('resetPassword');
    });

    it('inexistente → 404; id inválido → 400', async () => {
      const response = await detail(999).expect(404);
      expect(messageOf(response)).toBe('Usuário não encontrado.');

      await server()
        .get('/admin/users/abc')
        .set('Authorization', tokenOf(ADMIN))
        .expect(400);
    });
  });

  describe('edição', () => {
    const usuario = (id: number) => db.usuarios.find((u) => u.id === id)!;

    it('altera nome, telefone e CPF (com máscara) e devolve o detalhe atualizado', async () => {
      const response = await patch(CLIENTE_A, {
        nome: '  Ana Souza Lima ',
        telefone: '(41) 3333-4444',
        cpf: '111.444.777-35',
        updatedAt: versao(CLIENTE_A),
      }).expect(200);

      expect(response.body).toMatchObject({
        id: CLIENTE_A,
        nome: 'Ana Souza Lima',
        telefone: '4133334444',
        cpf: '11144477735',
      });
      expect(usuario(CLIENTE_A)).toMatchObject({
        nome: 'Ana Souza Lima',
        perfil: PerfilUsuario.CUSTOMER,
        email: 'ana@teste.local',
        ativo: true,
      });
      expect(JSON.stringify(response.body)).not.toContain('senha');
    });

    it('grava somente nome/telefone/CPF, condicionado à versão lida', async () => {
      await patch(CLIENTE_A, {
        telefone: '',
        updatedAt: versao(CLIENTE_A),
      }).expect(200);

      expect(db.prisma.usuario.updateMany).toHaveBeenCalledWith({
        where: {
          id: CLIENTE_A,
          updatedAt: new Date('2026-10-05T10:00:00.123Z'),
        },
        data: { telefone: null },
      });
      expect(usuario(CLIENTE_A).telefone).toBeNull();
    });

    it.each([
      ['perfil', PerfilUsuario.ADMIN],
      ['email', 'outro@teste.local'],
      ['senha', 'Nova@1234'],
      ['ativo', false],
      ['provider', ProviderUsuario.GOOGLE],
      ['id', 999],
      ['resetPasswordToken', 'x'],
    ])('campo proibido %s → 400 e nada gravado', async (campo, valor) => {
      const antes = { ...usuario(CLIENTE_A) };

      const response = await patch(CLIENTE_A, {
        nome: 'Outro nome',
        [campo]: valor,
        updatedAt: versao(CLIENTE_A),
      }).expect(400);

      expect(messageOf(response)).toEqual([
        `property ${campo} should not exist`,
      ]);
      expect(usuario(CLIENTE_A)).toEqual(antes);
    });

    it.each([
      [{ nome: '   ' }, 'Informe o nome.'],
      [{ telefone: '123' }, 'Telefone inválido. Informe DDD + número.'],
      [{ cpf: '111.111.111-11' }, 'CPF inválido.'],
    ])('validação %j → 400', async (campos, mensagem) => {
      const response = await patch(CLIENTE_A, {
        ...campos,
        updatedAt: versao(CLIENTE_A),
      }).expect(400);

      expect(messageOf(response)).toContain(mensagem);
      expect(db.prisma.usuario.updateMany).not.toHaveBeenCalled();
    });

    it('sem versão (updatedAt) ou versão inválida → 400', async () => {
      await patch(CLIENTE_A, { nome: 'X' }).expect(400);
      await patch(CLIENTE_A, { nome: 'X', updatedAt: 'ontem' }).expect(400);

      expect(db.prisma.usuario.updateMany).not.toHaveBeenCalled();
    });

    it('nenhum campo para alterar → 400', async () => {
      const response = await patch(CLIENTE_A, {
        updatedAt: versao(CLIENTE_A),
      }).expect(400);

      expect(messageOf(response)).toBe('Nenhuma alteração informada.');
    });

    it('conflito: usuário alterado depois de aberto → 409 CONFLITO_EDICAO e nada gravado', async () => {
      const versaoAberta = versao(CLIENTE_A);

      // Outra edição acontece antes (ex.: o próprio cliente no Minha Conta)
      await patch(CLIENTE_A, {
        nome: 'Ana (cliente)',
        updatedAt: versaoAberta,
      }).expect(200);

      const response = await patch(CLIENTE_A, {
        nome: 'Ana (admin)',
        updatedAt: versaoAberta,
      }).expect(409);

      expect(response.body).toMatchObject({ code: 'CONFLITO_EDICAO' });
      expect(usuario(CLIENTE_A).nome).toBe('Ana (cliente)');
    });

    it('inexistente → 404', async () => {
      await patch(999, {
        nome: 'X',
        updatedAt: new Date().toISOString(),
      }).expect(404);
    });

    it('editar dados não altera o perfil de um ADMIN nem de um CUSTOMER', async () => {
      await patch(ADMIN, {
        nome: 'Admin Renomeado',
        updatedAt: versao(ADMIN),
      }).expect(200);
      await patch(CLIENTE_B, {
        nome: 'Bruno L.',
        updatedAt: versao(CLIENTE_B),
      }).expect(200);

      expect(usuario(ADMIN).perfil).toBe(PerfilUsuario.ADMIN);
      expect(usuario(CLIENTE_B)).toMatchObject({
        perfil: PerfilUsuario.CUSTOMER,
        ativo: false,
      });
    });
  });
});
