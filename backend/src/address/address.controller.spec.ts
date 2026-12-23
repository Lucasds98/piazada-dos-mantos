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

import { AddressController } from './address.controller';
import { CreateAddressService } from './services/create-address.service';
import { DeleteAddressService } from './services/delete-address.service';
import { FindAddressService } from './services/find-address.service';
import { UpdateAddressService } from './services/update-address.service';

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

const CLIENTE = 'cliente@teste.local';
const ADMIN = 'admin@teste.local';
const OUTRO = 'outro@teste.local';

type Row = Record<string, unknown> & {
  id: number;
  usuarioId: number;
  principal: boolean;
  createdAt: Date;
};
type Where = Record<string, unknown>;

/** Prisma em memória: só o que o módulo de endereços usa. */
function createDatabase() {
  const db = { addresses: [] as Row[], blockedIds: new Set<number>() };
  let nextId = 1;
  let clock = 0;

  const matches = (row: Row, where: Where = {}) =>
    Object.entries(where).every(([key, value]) => row[key] === value);

  const prisma = {
    address: {
      findMany: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.addresses
            .filter((row) => matches(row, where))
            .sort(
              (a, b) =>
                Number(b.principal) - Number(a.principal) ||
                a.createdAt.getTime() - b.createdAt.getTime(),
            ),
        ),
      ),
      findFirst: jest.fn(
        ({ where, orderBy }: { where: Where; orderBy?: unknown }) => {
          const rows = db.addresses.filter((row) => matches(row, where));

          if (orderBy) {
            rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
          }

          return Promise.resolve(rows[0] ?? null);
        },
      ),
      count: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.addresses.filter((row) => matches(row, where)).length,
        ),
      ),
      create: jest.fn(({ data }: { data: Where }) => {
        const row = {
          pais: 'Brasil',
          ...data,
          id: nextId++,
          createdAt: new Date(1_700_000_000_000 + clock++ * 1000),
          updatedAt: new Date(),
        } as unknown as Row;

        db.addresses.push(row);

        return Promise.resolve(row);
      }),
      update: jest.fn(({ where, data }: { where: Where; data: Where }) => {
        const row = db.addresses.find((item) => item.id === where.id)!;

        Object.assign(row, data, { updatedAt: new Date() });

        return Promise.resolve(row);
      }),
      updateMany: jest.fn(({ where, data }: { where: Where; data: Where }) => {
        const rows = db.addresses.filter((row) => matches(row, where));

        rows.forEach((row) => Object.assign(row, data));

        return Promise.resolve({ count: rows.length });
      }),
      delete: jest.fn(({ where }: { where: Where }) => {
        // Simula FK RESTRICT de um pedido ainda vinculado
        if (db.blockedIds.has(where.id as number)) {
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('fk', {
              code: 'P2003',
              clientVersion: 'test',
            }),
          );
        }

        db.addresses = db.addresses.filter((row) => row.id !== where.id);

        return Promise.resolve({});
      }),
    },
    $transaction: jest.fn(),
  };

  prisma.$transaction.mockImplementation(
    (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );

  return { db, prisma };
}

const VALID = {
  apelido: 'Casa',
  destinatario: 'Lucas Teste',
  cpf: '529.982.247-25',
  telefone: '(41) 99999-8888',
  cep: '80010-000',
  endereco: 'Rua XV de Novembro',
  numero: '100',
  complemento: 'Apto 12',
  bairro: 'Centro',
  cidade: 'Curitiba',
  estado: 'pr',
};

type AddressBody = Record<string, unknown> & {
  id: number;
  principal: boolean;
};

describe('Endereços (/addresses)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let store: ReturnType<typeof createDatabase>;

  const auth = (email: string) => {
    const user = USERS[email];

    return `Bearer ${jwt.sign({ sub: user.id, email, perfil: user.perfil, tv: 0 })}`;
  };

  const server = () => request(app.getHttpServer());

  const create = (body: object, email = CLIENTE) =>
    server().post('/addresses').set('Authorization', auth(email)).send(body);

  const list = async (email = CLIENTE) =>
    (
      await server()
        .get('/addresses')
        .set('Authorization', auth(email))
        .expect(200)
    ).body as AddressBody[];

  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;

  beforeEach(async () => {
    store = createDatabase();

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [AddressController],
      providers: [
        JwtStrategy,
        FindAddressService,
        CreateAddressService,
        UpdateAddressService,
        DeleteAddressService,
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
    it.each([
      ['get', '/addresses'],
      ['get', '/addresses/1'],
      ['post', '/addresses'],
      ['patch', '/addresses/1'],
      ['delete', '/addresses/1'],
    ] as const)('%s %s → 401', async (method, url) => {
      await server()[method](url).send(VALID).expect(401);
      expect(store.db.addresses).toHaveLength(0);
    });
  });

  describe.each([
    ['CUSTOMER', CLIENTE],
    ['ADMIN', ADMIN],
  ])('%s: CRUD dos próprios endereços', (_perfil, email) => {
    it('lista vazia, cria, consulta, altera e exclui', async () => {
      expect(await list(email)).toEqual([]);

      const created = (await create(VALID, email).expect(201))
        .body as AddressBody;

      expect(store.db.addresses[0].usuarioId).toBe(USERS[email].id);

      await server()
        .get(`/addresses/${created.id}`)
        .set('Authorization', auth(email))
        .expect(200);

      const updated = (
        await server()
          .patch(`/addresses/${created.id}`)
          .set('Authorization', auth(email))
          .send({ numero: '200' })
          .expect(200)
      ).body as AddressBody;

      expect(updated.numero).toBe('200');

      await server()
        .delete(`/addresses/${created.id}`)
        .set('Authorization', auth(email))
        .expect(200);

      expect(await list(email)).toEqual([]);
    });
  });

  describe('criação e normalização', () => {
    it('normaliza CEP, CPF, telefone e UF; gera cepFormatado; país padrão', async () => {
      const body = (await create(VALID).expect(201)).body as AddressBody;

      expect(body).toMatchObject({
        cep: '80010000',
        cepFormatado: '80010-000',
        cpf: '52998224725',
        telefone: '41999998888',
        estado: 'PR',
        pais: 'Brasil',
        principal: true,
      });
    });

    it('campos opcionais vazios viram null', async () => {
      const body = (
        await create({
          ...VALID,
          apelido: '  ',
          cpf: '',
          telefone: '',
          complemento: '',
        }).expect(201)
      ).body as AddressBody;

      expect(body).toMatchObject({
        apelido: null,
        cpf: null,
        telefone: null,
        complemento: null,
      });
    });

    it('CPF e telefone não são obrigatórios', async () => {
      const semDocumentos = { ...VALID, cpf: undefined, telefone: undefined };

      await create(semDocumentos).expect(201);
    });

    it.each([
      ['destinatário vazio', { destinatario: '   ' }],
      ['CEP com 7 dígitos', { cep: '8001000' }],
      ['CEP ausente', { cep: undefined }],
      ['UF inexistente', { estado: 'XX' }],
      ['CPF com dígito errado', { cpf: '529.982.247-26' }],
      ['CPF repetido', { cpf: '111.111.111-11' }],
      ['telefone curto', { telefone: '9999' }],
      ['número ausente', { numero: '' }],
      ['bairro ausente', { bairro: undefined }],
      ['cidade ausente', { cidade: undefined }],
      ['endereço longo demais', { endereco: 'A'.repeat(201) }],
      ['principal não booleano', { principal: 'sim' }],
    ])('%s → 400', async (_caso, override) => {
      await create({ ...VALID, ...override }).expect(400);
      expect(store.db.addresses).toHaveLength(0);
    });

    it('não aceita usuarioId, cepFormatado ou id no body (400)', async () => {
      await create({ ...VALID, usuarioId: 30 }).expect(400);
      await create({ ...VALID, cepFormatado: '00000-000' }).expect(400);
      await create({ ...VALID, id: 99 }).expect(400);
      expect(store.db.addresses).toHaveLength(0);
    });
  });

  describe('endereço principal', () => {
    it('o primeiro é principal; marcar outro troca o principal', async () => {
      const a = (await create(VALID).expect(201)).body as AddressBody;
      const b = (await create({ ...VALID, apelido: 'Trabalho' }).expect(201))
        .body as AddressBody;

      expect(a.principal).toBe(true);
      expect(b.principal).toBe(false);

      await create({ ...VALID, apelido: 'Praia', principal: true }).expect(201);

      const principais = (await list()).filter((item) => item.principal);

      expect(principais).toHaveLength(1);
      expect(principais[0].apelido).toBe('Praia');
    });

    it('PATCH principal=true troca; principal=false no atual → 409', async () => {
      const a = (await create(VALID).expect(201)).body as AddressBody;
      const b = (await create(VALID).expect(201)).body as AddressBody;

      await server()
        .patch(`/addresses/${a.id}`)
        .set('Authorization', auth(CLIENTE))
        .send({ principal: false })
        .expect(409);

      await server()
        .patch(`/addresses/${b.id}`)
        .set('Authorization', auth(CLIENTE))
        .send({ principal: true })
        .expect(200);

      const enderecos = await list();

      expect(enderecos.find((item) => item.principal)?.id).toBe(b.id);
      expect(enderecos.filter((item) => item.principal)).toHaveLength(1);
    });

    it('excluir o principal promove o mais antigo restante', async () => {
      const a = (await create(VALID).expect(201)).body as AddressBody;
      const b = (await create(VALID).expect(201)).body as AddressBody;
      await create(VALID).expect(201);

      await server()
        .delete(`/addresses/${a.id}`)
        .set('Authorization', auth(CLIENTE))
        .expect(200);

      expect((await list()).find((item) => item.principal)?.id).toBe(b.id);
    });

    it('principal é por usuário (não afeta outros usuários)', async () => {
      await create(VALID).expect(201);
      await create({ ...VALID, principal: true }, OUTRO).expect(201);

      expect((await list()).filter((item) => item.principal)).toHaveLength(1);
      expect((await list(OUTRO)).filter((item) => item.principal)).toHaveLength(
        1,
      );
    });
  });

  describe('alteração', () => {
    it('não permite apagar campo obrigatório (null → 400)', async () => {
      const a = (await create(VALID).expect(201)).body as AddressBody;

      const response = await server()
        .patch(`/addresses/${a.id}`)
        .set('Authorization', auth(CLIENTE))
        .send({ cidade: null })
        .expect(400);

      expect(messageOf(response)).toBe('Os campos cidade são obrigatórios.');
    });

    it('altera CEP regenerando cepFormatado; limpa opcionais com null', async () => {
      const a = (await create(VALID).expect(201)).body as AddressBody;

      const body = (
        await server()
          .patch(`/addresses/${a.id}`)
          .set('Authorization', auth(CLIENTE))
          .send({ cep: '01310-100', complemento: null, cpf: '' })
          .expect(200)
      ).body as AddressBody;

      expect(body).toMatchObject({
        cep: '01310100',
        cepFormatado: '01310-100',
        complemento: null,
        cpf: null,
      });
    });

    it('valida campos alterados (UF inválida → 400)', async () => {
      const a = (await create(VALID).expect(201)).body as AddressBody;

      await server()
        .patch(`/addresses/${a.id}`)
        .set('Authorization', auth(CLIENTE))
        .send({ estado: 'ZZ' })
        .expect(400);
    });
  });

  describe('isolamento entre usuários', () => {
    let doCliente: number;

    beforeEach(async () => {
      ({ id: doCliente } = (await create(VALID).expect(201))
        .body as AddressBody);
    });

    it('outro usuário não lista o endereço', async () => {
      expect(await list(OUTRO)).toEqual([]);
    });

    it('outro usuário não consulta (404)', async () => {
      await server()
        .get(`/addresses/${doCliente}`)
        .set('Authorization', auth(OUTRO))
        .expect(404);
    });

    it('outro usuário não altera (404)', async () => {
      await server()
        .patch(`/addresses/${doCliente}`)
        .set('Authorization', auth(OUTRO))
        .send({ numero: '999' })
        .expect(404);

      expect(store.db.addresses[0].numero).toBe('100');
    });

    it('outro usuário não exclui (404)', async () => {
      await server()
        .delete(`/addresses/${doCliente}`)
        .set('Authorization', auth(OUTRO))
        .expect(404);

      expect(store.db.addresses).toHaveLength(1);
    });

    it('ADMIN também não acessa endereço de outro usuário (404)', async () => {
      await server()
        .get(`/addresses/${doCliente}`)
        .set('Authorization', auth(ADMIN))
        .expect(404);
    });

    it('endereço inexistente → 404', async () => {
      await server()
        .get('/addresses/9999')
        .set('Authorization', auth(CLIENTE))
        .expect(404);
    });
  });

  it('exclusão bloqueada pelo banco (vínculo com pedido) → 409, sem 500', async () => {
    const a = (await create(VALID).expect(201)).body as AddressBody;

    store.db.blockedIds.add(a.id);

    const response = await server()
      .delete(`/addresses/${a.id}`)
      .set('Authorization', auth(CLIENTE))
      .expect(409);

    expect(messageOf(response)).toBe(
      'Este endereço está vinculado a pedidos e não pode ser excluído.',
    );
    expect(store.db.addresses).toHaveLength(1);
  });
});
