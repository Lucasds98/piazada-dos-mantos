import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario, Prisma, SizeGrade } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { AuthTokenService } from '../auth/auth-token.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';

import { SizeController } from './size.controller';
import { LOCK_TAMANHOS } from './size.rules';
import { CreateSizeService } from './services/create-size.service';
import { DeleteSizeService } from './services/delete-size.service';
import { FindSizeGradesService } from './services/find-size-grades.service';
import { FindSizeService } from './services/find-size.service';
import { UpdateSizeGradeService } from './services/update-size-grade.service';
import { UpdateSizeService } from './services/update-size.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

const ADMIN = 1;
const CLIENTE = 10;

type SizeRow = {
  id: number;
  grade: SizeGrade;
  nome: string;
  slug: string;
  codigoFornecedor: string | null;
  ordem: number;
  ativo: boolean;
};

type Where = {
  grade?: SizeGrade;
  id?: number | { not: number };
  nome?: string;
  slug?: string;
  ordem?: number;
  OR?: Where[];
  AND?: Where[];
};

/** Grade padrão da loja (dados fictícios). */
const GRADE: Array<[string, number, string | null]> = [
  ['P', 1, null],
  ['M', 2, null],
  ['G', 3, null],
  ['GG', 4, null],
  ['2XL', 5, null],
  ['3XL', 6, 'XXXL'],
  ['4XL', 7, null],
];

function matches(row: SizeRow, where: Where): boolean {
  if (where.OR && !where.OR.some((w) => matches(row, w))) return false;
  if (where.AND && !where.AND.every((w) => matches(row, w))) return false;
  if (typeof where.id === 'number' && row.id !== where.id) return false;
  if (typeof where.id === 'object' && row.id === where.id.not) return false;
  if (where.grade !== undefined && row.grade !== where.grade) return false;
  if (where.nome !== undefined && row.nome !== where.nome) return false;
  if (where.slug !== undefined && row.slug !== where.slug) return false;
  if (where.ordem !== undefined && row.ordem !== where.ordem) return false;
  return true;
}

// Um "tique" entre a leitura e a gravação: sem a trava, duas requisições
// simultâneas leriam a ordem livre antes de qualquer uma gravar
const tique = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Prisma em memória: somente o que os services e o JwtStrategy usam.
 * pg_advisory_xact_lock é simulado como uma fila: a trava fica com a
 * transação até o fim do callback (como o "xact" do PostgreSQL).
 *
 * portaoOrdem (testes de corrida): a busca "a ordem está livre?" espera
 * até N requisições chegarem a ela (ou ESPERA_PORTAO_MS). Sem a trava, as
 * duas chegam juntas e leem a ordem livre; com a trava, a 2ª fica presa no
 * lock e só lê depois da 1ª gravar. O resultado não depende do tempo das
 * requisições HTTP.
 */
const ESPERA_PORTAO_MS = 300;

function createDatabase({ simularTrava = true, portaoOrdem = 0 } = {}) {
  let sizes: SizeRow[] = GRADE.map(([nome, ordem, codigoFornecedor], i) => ({
    id: i + 1,
    grade: SizeGrade.ADULTO,
    nome,
    slug: nome.toLowerCase(),
    codigoFornecedor,
    ordem,
    ativo: true,
  }));
  let proximoId = 100;

  let chegadas = 0;
  let abrirPortao: () => void = () => {};
  const portao = new Promise<void>((resolve) => {
    abrirPortao = resolve;
  });

  async function esperarPortao() {
    chegadas += 1;
    if (chegadas >= portaoOrdem) abrirPortao();

    await Promise.race([
      portao,
      new Promise((resolve) => setTimeout(resolve, ESPERA_PORTAO_MS)),
    ]);
  }

  const usuarios = [
    {
      id: ADMIN,
      email: 'admin@teste.local',
      perfil: PerfilUsuario.ADMIN,
      ativo: true,
      tokenVersion: 0,
    },
    {
      id: CLIENTE,
      email: 'cliente@teste.local',
      perfil: PerfilUsuario.CUSTOMER,
      ativo: true,
      tokenVersion: 0,
    },
  ];

  const size = {
    findMany: jest.fn(() =>
      Promise.resolve([...sizes].sort((a, b) => a.ordem - b.ordem)),
    ),
    findUnique: jest.fn(async ({ where }: { where: { id: number } }) => {
      await tique();
      return sizes.find((s) => s.id === where.id) ?? null;
    }),
    findFirst: jest.fn(async ({ where }: { where: Where }) => {
      await tique();
      if (portaoOrdem && where.ordem !== undefined) await esperarPortao();
      return sizes.find((s) => matches(s, where)) ?? null;
    }),
    create: jest.fn(async ({ data }: { data: Omit<SizeRow, 'id'> }) => {
      await tique();
      const row = { id: proximoId++, ...data };
      sizes.push(row);
      return row;
    }),
    update: jest.fn(
      async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Partial<SizeRow>;
      }) => {
        await tique();
        sizes = sizes.map((s) => (s.id === where.id ? { ...s, ...data } : s));
        return sizes.find((s) => s.id === where.id);
      },
    ),
  };

  let fila: Promise<void> = Promise.resolve();
  const executeRaw = jest.fn();

  const prisma = {
    usuario: {
      // JwtStrategy busca o usuário do token pelo id (sub)
      findUnique: ({ where }: { where: { id: number } }) =>
        Promise.resolve(usuarios.find((u) => u.id === where.id) ?? null),
    },
    size,
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      let liberar: (() => void) | undefined;

      const tx = {
        size,
        $executeRaw: async (sql: Prisma.Sql) => {
          executeRaw(sql);

          if (!simularTrava) return 0;

          const anterior = fila;
          fila = new Promise<void>((resolve) => {
            liberar = resolve;
          });
          await anterior;
          return 1;
        },
      };

      try {
        return await fn(tx);
      } finally {
        liberar?.();
      }
    }),
  };

  return {
    prisma,
    size,
    executeRaw,
    rows: () => sizes,
    byNome: (nome: string) => sizes.find((s) => s.nome === nome),
    add: (row: Omit<SizeRow, 'id'>) => {
      const novo = { id: proximoId++, ...row };
      sizes.push(novo);
      return novo;
    },
  };
}

describe('Tamanhos (/sizes)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let db: ReturnType<typeof createDatabase>;

  const tokenOf = (id: number) => {
    const user = id === ADMIN ? 'admin@teste.local' : 'cliente@teste.local';

    return `Bearer ${jwt.sign({ sub: id, email: user, tv: 0 })}`;
  };

  const server = () => request(app.getHttpServer());
  const post = (body: object, as = ADMIN) =>
    server().post('/sizes').set('Authorization', tokenOf(as)).send(body);
  const patch = (id: number, body: object, as = ADMIN) =>
    server().patch(`/sizes/${id}`).set('Authorization', tokenOf(as)).send(body);

  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;
  const bodyOf = (response: request.Response) => response.body as SizeRow;

  async function montar(options?: {
    simularTrava?: boolean;
    portaoOrdem?: number;
  }) {
    db = createDatabase(options);

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [SizeController],
      providers: [
        JwtStrategy,
        UsersService,
        AuthTokenService,
        CreateSizeService,
        FindSizeService,
        UpdateSizeService,
        DeleteSizeService,
        FindSizeGradesService,
        UpdateSizeGradeService,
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
  }

  beforeEach(async () => {
    await montar();
  });

  afterEach(async () => {
    await app.close();
  });

  const NOVO = { nome: '5XL', slug: '5xl', ordem: 8 };

  describe('autorização (backend)', () => {
    it('POST e PATCH sem token → 401', async () => {
      await server().post('/sizes').send(NOVO).expect(401);
      await server().patch('/sizes/1').send({ ativo: false }).expect(401);
    });

    it('CUSTOMER → 403 ao cadastrar e ao editar; nada é gravado', async () => {
      const criar = await post(NOVO, CLIENTE).expect(403);
      const editar = await patch(6, { ordem: 9 }, CLIENTE).expect(403);

      expect(messageOf(criar)).toBe('Acesso restrito a administradores.');
      expect(messageOf(editar)).toBe('Acesso restrito a administradores.');
      expect(db.prisma.$transaction).not.toHaveBeenCalled();
      expect(db.rows()).toHaveLength(7);
      expect(db.byNome('3XL')?.ordem).toBe(6);
    });

    it('GET continua público', async () => {
      await server().get('/sizes').expect(200);
    });
  });

  describe('código do fornecedor opcional', () => {
    it('cadastro sem o campo → 201 e grava null', async () => {
      const response = await post(NOVO).expect(201);

      expect(bodyOf(response).codigoFornecedor).toBeNull();
      expect(db.byNome('5XL')?.codigoFornecedor).toBeNull();
    });

    it.each([
      ['null', null, null],
      ['vazio', '', null],
      ['só espaços', '   ', null],
      ['com espaços nas pontas', ' XXXXXL ', 'XXXXXL'],
    ])('cadastro com %s', async (_caso, codigoFornecedor, esperado) => {
      await post({ ...NOVO, codigoFornecedor }).expect(201);

      expect(db.byNome('5XL')?.codigoFornecedor).toBe(esperado);
    });

    it('cadastro com código que não é texto → 400', async () => {
      await post({ ...NOVO, codigoFornecedor: 123 }).expect(400);

      expect(db.byNome('5XL')).toBeUndefined();
    });

    it.each([
      ['null', null],
      ['vazio', ''],
    ])('edição com código %s limpa o código', async (_caso, codigo) => {
      await patch(6, { codigoFornecedor: codigo }).expect(200);

      expect(db.byNome('3XL')?.codigoFornecedor).toBeNull();
    });

    it('edição sem o campo mantém o código atual', async () => {
      await patch(6, { nome: '3XL', ativo: false }).expect(200);

      expect(db.byNome('3XL')).toMatchObject({
        codigoFornecedor: 'XXXL',
        ativo: false,
      });
    });

    it('edição de tamanho sem código, sem informar o código', async () => {
      await patch(2, { ordem: 9 }).expect(200);

      expect(db.byNome('M')).toMatchObject({
        ordem: 9,
        codigoFornecedor: null,
      });
    });
  });

  describe('ordem única: cadastro (POST)', () => {
    it('ordem já usada → 409 com o tamanho que a ocupa; nada é criado', async () => {
      const response = await post({ ...NOVO, ordem: 6 }).expect(409);

      expect(messageOf(response)).toBe(
        'A posição 6 já é usada pelo tamanho 3XL.',
      );
      expect(db.size.create).not.toHaveBeenCalled();
      expect(db.rows()).toHaveLength(7);
    });

    it('ordem de tamanho inativo também conta', async () => {
      await patch(7, { ativo: false }).expect(200);

      const response = await post({ ...NOVO, ordem: 7 }).expect(409);

      expect(messageOf(response)).toBe(
        'A posição 7 já é usada pelo tamanho 4XL.',
      );
    });

    it('ordem livre → 201', async () => {
      const response = await post(NOVO).expect(201);

      expect(bodyOf(response)).toMatchObject({
        nome: '5XL',
        ordem: 8,
        ativo: true,
      });
    });

    it('nome/slug repetidos continuam com a mensagem de antes', async () => {
      const response = await post({ nome: 'GG', slug: 'x', ordem: 9 }).expect(
        409,
      );

      expect(messageOf(response)).toBe(
        'Já existe um tamanho com este nome ou slug.',
      );
    });

    it('mesmo nome e mesma posição na grade infantil não conflitam', async () => {
      db.add({
        grade: SizeGrade.INFANTIL,
        nome: '5XL',
        slug: 'infantil-5xl',
        codigoFornecedor: null,
        ordem: 8,
        ativo: true,
      });

      await post(NOVO).expect(201);
    });

    it('a trava de tamanhos é obtida antes das conferências', async () => {
      await post(NOVO).expect(201);

      expect(db.executeRaw).toHaveBeenCalledTimes(1);

      const [[sql]] = db.executeRaw.mock.calls as Prisma.Sql[][];
      expect(sql.sql).toContain('pg_advisory_xact_lock');
      expect(sql.values).toEqual([LOCK_TAMANHOS.classe, LOCK_TAMANHOS.objeto]);

      const ordemTrava = db.executeRaw.mock.invocationCallOrder[0];
      const ordemBusca = db.size.findFirst.mock.invocationCallOrder[0];
      expect(ordemTrava).toBeLessThan(ordemBusca);
    });

    it('dois cadastros simultâneos com a mesma ordem: só um é gravado', async () => {
      await app.close();
      await montar({ portaoOrdem: 2 });

      const [a, b] = await Promise.all([
        post({ nome: '5XL', slug: '5xl', ordem: 8 }),
        post({ nome: '6XL', slug: '6xl', ordem: 8 }),
      ]);

      expect([a.status, b.status].sort()).toEqual([201, 409]);
      expect(db.rows().filter((s) => s.ordem === 8)).toHaveLength(1);
    });

    it('controle: sem a trava, a mesma corrida gravaria a ordem duas vezes', async () => {
      await app.close();
      await montar({ simularTrava: false, portaoOrdem: 2 });

      const [a, b] = await Promise.all([
        post({ nome: '5XL', slug: '5xl', ordem: 8 }),
        post({ nome: '6XL', slug: '6xl', ordem: 8 }),
      ]);

      expect([a.status, b.status]).toEqual([201, 201]);
      expect(db.rows().filter((s) => s.ordem === 8)).toHaveLength(2);
    });
  });

  describe('ordem única: edição (PATCH)', () => {
    it('alterar para uma ordem já usada → 409; nada muda', async () => {
      const response = await patch(5, { ordem: 6 }).expect(409);

      expect(messageOf(response)).toBe(
        'A posição 6 já é usada pelo tamanho 3XL.',
      );
      expect(db.size.update).not.toHaveBeenCalled();
      expect(db.byNome('2XL')?.ordem).toBe(5);
    });

    it('manter a própria ordem (formulário completo) → 200', async () => {
      await patch(5, {
        nome: '2XL',
        slug: '2xl',
        codigoFornecedor: null,
        ordem: 5,
        ativo: true,
      }).expect(200);
    });

    it('ordem livre → 200 (2XL vira especial com ordem 8)', async () => {
      await patch(5, { ordem: 8 }).expect(200);

      expect(db.byNome('2XL')?.ordem).toBe(8);
    });

    it('registro antigo que já repete a ordem pode ter outros campos editados', async () => {
      const legado = db.add({
        grade: SizeGrade.ADULTO,
        nome: 'XG',
        slug: 'xg',
        codigoFornecedor: null,
        ordem: 6,
        ativo: true,
      });

      await patch(legado.id, { nome: 'XG', ordem: 6, ativo: false }).expect(
        200,
      );

      expect(db.byNome('XG')?.ativo).toBe(false);
    });

    it('duas edições simultâneas para a mesma ordem: só uma é gravada', async () => {
      await app.close();
      await montar({ portaoOrdem: 2 });

      const [a, b] = await Promise.all([
        patch(1, { ordem: 9 }),
        patch(2, { ordem: 9 }),
      ]);

      expect([a.status, b.status].sort()).toEqual([200, 409]);
      expect(db.rows().filter((s) => s.ordem === 9)).toHaveLength(1);
    });

    it('controle: sem a trava, as duas edições gravariam a mesma ordem', async () => {
      await app.close();
      await montar({ simularTrava: false, portaoOrdem: 2 });

      const [a, b] = await Promise.all([
        patch(1, { ordem: 9 }),
        patch(2, { ordem: 9 }),
      ]);

      expect([a.status, b.status]).toEqual([200, 200]);
      expect(db.rows().filter((s) => s.ordem === 9)).toHaveLength(2);
    });

    it('tamanho inexistente → 404', async () => {
      const response = await patch(999, { ordem: 9 }).expect(404);

      expect(messageOf(response)).toBe('Tamanho não encontrado.');
    });

    it('nome repetido continua com a mensagem de antes', async () => {
      const response = await patch(1, { nome: 'M' }).expect(409);

      expect(messageOf(response)).toBe(
        'Já existe outro tamanho com este nome ou slug.',
      );
    });
  });

  describe('validação da edição (antes o PATCH não validava)', () => {
    it.each([
      ['ordem em texto', { ordem: '9' }],
      ['ordem negativa', { ordem: -1 }],
      ['ordem fracionada', { ordem: 2.5 }],
      ['ativo em texto', { ativo: 'sim' }],
      ['campo desconhecido', { preco: 10 }],
    ])('%s → 400; nada é gravado', async (_caso, body) => {
      await patch(1, body).expect(400);

      expect(db.prisma.$transaction).not.toHaveBeenCalled();
    });

    it('somente o status (Ativar/Desativar da tela) → 200', async () => {
      await patch(2, { ativo: false }).expect(200);

      expect(db.byNome('M')?.ativo).toBe(false);
    });
  });

  describe('null na edição (colunas não anuláveis)', () => {
    it.each(['nome', 'slug', 'ordem', 'ativo'])(
      '%s: null → 400 com a validação do campo; nada é gravado',
      async (campo) => {
        const antes = { ...db.byNome('3XL') };

        const response = await patch(6, { [campo]: null }).expect(400);

        const mensagens = messageOf(response) as string[];
        expect(mensagens.length).toBeGreaterThan(0);
        expect(mensagens.every((m) => m.startsWith(`${campo} `))).toBe(true);

        // Recusado no ValidationPipe: nem chega ao service
        expect(db.prisma.$transaction).not.toHaveBeenCalled();
        expect(db.size.update).not.toHaveBeenCalled();
        expect(db.byNome('3XL')).toEqual(antes);
      },
    );

    it('null junto com campos válidos também é recusado por inteiro', async () => {
      await patch(6, { codigoFornecedor: null, ordem: null }).expect(400);

      expect(db.size.update).not.toHaveBeenCalled();
      expect(db.byNome('3XL')).toMatchObject({
        ordem: 6,
        codigoFornecedor: 'XXXL',
      });
    });

    it('codigoFornecedor: null continua aceito e apaga o código', async () => {
      const response = await patch(6, { codigoFornecedor: null }).expect(200);

      expect(bodyOf(response).codigoFornecedor).toBeNull();
      expect(db.byNome('3XL')).toMatchObject({
        nome: '3XL',
        slug: '3xl',
        ordem: 6,
        ativo: true,
        codigoFornecedor: null,
      });
      expect(db.size.update).toHaveBeenCalledWith({
        where: { id: 6 },
        data: { codigoFornecedor: null },
      });
    });

    it('campos ausentes continuam opcionais (edição parcial)', async () => {
      await patch(6, {}).expect(200);

      expect(db.byNome('3XL')).toMatchObject({
        ordem: 6,
        codigoFornecedor: 'XXXL',
      });
    });
  });
});
