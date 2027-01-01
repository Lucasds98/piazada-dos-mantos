import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario, Prisma } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { PriceCalculationService } from '../settings/price-calculation.service';
import { StoreSettingsService } from '../settings/store-settings.service';
import { UsersService } from '../users/users.service';

import { CartController } from './cart.controller';
import { AddCartItemService } from './services/add-cart-item.service';
import { ClearCartService } from './services/clear-cart.service';
import { FindCartService } from './services/find-cart.service';
import { RemoveCartItemService } from './services/remove-cart-item.service';
import { UpdateCartItemService } from './services/update-cart-item.service';
import { CartItemRulesValidator } from './validators/cart-item-rules.validator';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

// Mesmos valores das configurações atuais da loja
const PERSONALIZACAO = 35;
const TAMANHO_ESPECIAL = 29.99;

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

/* ------------------------------------------------------------------ */
/* Prisma em memória: só o que o carrinho e o cálculo de preço usam    */
/* ------------------------------------------------------------------ */

type Row = Record<string, unknown> & { id: number };
type Where = Record<string, unknown>;

function createDatabase() {
  const db: Record<string, Row[]> = {
    products: [
      { id: 1, nome: 'Camisa A', ativo: true, deletedAt: null },
      { id: 2, nome: 'Camisa B', ativo: true, deletedAt: null },
      { id: 3, nome: 'Camisa excluída', ativo: true, deletedAt: new Date() },
      { id: 4, nome: 'Camisa inativa', ativo: false, deletedAt: null },
    ],
    variants: [
      // Pronta entrega, R$ 100
      {
        id: 10,
        productId: 1,
        nome: 'Torcedor',
        disponibilidade: 'PRONTA_ENTREGA',
        preco: 100,
        ativo: true,
        prazoDias: null,
      },
      // Sob encomenda, R$ 150
      {
        id: 11,
        productId: 1,
        nome: 'Jogador',
        disponibilidade: 'SOB_ENCOMENDA',
        preco: 150,
        ativo: true,
        prazoDias: 30,
      },
      {
        id: 12,
        productId: 1,
        nome: 'Inativa',
        disponibilidade: 'PRONTA_ENTREGA',
        preco: 100,
        ativo: false,
        prazoDias: null,
      },
      {
        id: 13,
        productId: 1,
        nome: 'Sem preço',
        disponibilidade: 'SOB_ENCOMENDA',
        preco: null,
        ativo: true,
        prazoDias: null,
      },
      // Sob encomenda, R$ 100 (aceita personalização)
      {
        id: 14,
        productId: 1,
        nome: 'Torcedor · Manga comprida',
        disponibilidade: 'SOB_ENCOMENDA',
        preco: 100,
        ativo: true,
        prazoDias: 20,
      },
      {
        id: 20,
        productId: 2,
        nome: 'Torcedor',
        disponibilidade: 'PRONTA_ENTREGA',
        preco: 80,
        ativo: true,
        prazoDias: null,
      },
      {
        id: 40,
        productId: 4,
        nome: 'Torcedor',
        disponibilidade: 'PRONTA_ENTREGA',
        preco: 80,
        ativo: true,
        prazoDias: null,
      },
    ],
    sizes: [
      { id: 1, nome: 'P', ordem: 1, ativo: true },
      { id: 2, nome: 'M', ordem: 2, ativo: true },
      { id: 3, nome: 'G', ordem: 3, ativo: true },
      { id: 6, nome: '2G', ordem: 6, ativo: true, especial: true },
      { id: 9, nome: 'Desativado', ordem: 3, ativo: false },
    ].map((size) => ({
      grade: 'ADULTO',
      especial: false,
      adicional: null,
      ...size,
    })),
    variantSizes: [
      // M: 5 em estoque, 2 reservados → 3 disponíveis
      { id: 100, variantId: 10, sizeId: 2, sku: 'A-M' },
      { id: 101, variantId: 10, sizeId: 6, sku: 'A-2G' },
      { id: 103, variantId: 10, sizeId: 1, sku: 'A-P' },
      { id: 104, variantId: 10, sizeId: 9, sku: 'A-X' },
      { id: 102, variantId: 11, sizeId: 2, sku: 'J-M' },
      { id: 105, variantId: 13, sizeId: 2, sku: 'S-M' },
      { id: 106, variantId: 14, sizeId: 2, sku: 'E-M' },
      { id: 107, variantId: 14, sizeId: 6, sku: 'E-2G' },
      { id: 108, variantId: 11, sizeId: 1, sku: 'J-P' },
      { id: 109, variantId: 12, sizeId: 1, sku: 'I-P' },
      { id: 110, variantId: 10, sizeId: 3, sku: 'A-G' },
      { id: 200, variantId: 20, sizeId: 2, sku: 'B-M' },
      { id: 400, variantId: 40, sizeId: 2, sku: 'I-M' },
    ].map((vs) => ({
      ...vs,
      // Fornecedor aceita encomenda: modo calculado por tamanho + estoque
      aceitaEncomenda: [102, 105, 106, 107, 110].includes(vs.id),
    })),
    stocks: [
      { id: 1, variantSizeId: 100, quantidade: 5, reservado: 2 },
      { id: 2, variantSizeId: 101, quantidade: 10, reservado: 0 },
      { id: 3, variantSizeId: 103, quantidade: 0, reservado: 0 },
      { id: 4, variantSizeId: 104, quantidade: 10, reservado: 0 },
      { id: 5, variantSizeId: 102, quantidade: 0, reservado: 0 },
      { id: 6, variantSizeId: 200, quantidade: 10, reservado: 0 },
      // Aceita encomenda e tem estoque físico: 2 pronta entrega, resto encomenda
      { id: 7, variantSizeId: 107, quantidade: 2, reservado: 0 },
      { id: 8, variantSizeId: 108, quantidade: 0, reservado: 0 },
      // G da versão 10 (legado PRONTA_ENTREGA): aceita encomenda, 2 em estoque
      { id: 9, variantSizeId: 110, quantidade: 2, reservado: 0 },
    ],
    patches: [
      { id: 1000, variantId: 10, nome: 'Libertadores', preco: 25, ativo: true },
      { id: 1001, variantId: 10, nome: 'Inativo', preco: 25, ativo: false },
      { id: 1003, variantId: 10, nome: 'Brasileirão', preco: 15, ativo: true },
      { id: 1004, variantId: 14, nome: 'Libertadores', preco: 25, ativo: true },
      {
        id: 1002,
        variantId: 20,
        nome: 'Outra variante',
        preco: 25,
        ativo: true,
      },
    ],
    carts: [],
    cartItems: [],
  };

  let nextId = 1;

  const byId = (table: string, id: unknown) =>
    db[table].find((row) => row.id === id) ?? null;

  // Relações usadas nos filtros (where aninhado)
  const relations: Record<
    string,
    Record<string, (row: Row) => [string, Row | null]>
  > = {
    cartItems: { cart: (row) => ['carts', byId('carts', row.cartId)] },
    variants: {
      product: (row) => ['products', byId('products', row.productId)],
    },
  };

  const matches = (table: string, row: Row, where: Where = {}): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (value === undefined) return true;

      const relation = relations[table]?.[key];

      if (relation) {
        const [relTable, related] = relation(row);

        return !!related && matches(relTable, related, value as Where);
      }

      if (
        value !== null &&
        typeof value === 'object' &&
        !(value instanceof Date)
      ) {
        if ('not' in value) return row[key] !== value.not;
      }

      return (row[key] ?? null) === value;
    });

  const sizeOf = (variantSize: Row) => ({
    ...variantSize,
    size: byId('sizes', variantSize.sizeId),
    estoque:
      db.stocks.find((stock) => stock.variantSizeId === variantSize.id) ?? null,
  });

  const joinItem = (item: Row) => {
    const product = byId('products', item.productId);

    return {
      ...item,
      Product: product
        ? { ...product, images: [], team: null, category: null, season: null }
        : null,
      variant: { ...byId('variants', item.variantId), images: [] },
      productSize: sizeOf(byId('variantSizes', item.productSizeId) as Row),
      patch: item.patchId ? byId('patches', item.patchId) : null,
    };
  };

  const prisma = {
    product: {
      findFirst: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.products.find((row) => matches('products', row, where)) ?? null,
        ),
      ),
    },
    productVariant: {
      findFirst: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.variants.find((row) => matches('variants', row, where)) ?? null,
        ),
      ),
    },
    productVariantSize: {
      findFirst: jest.fn(({ where }: { where: Where }) => {
        const row = db.variantSizes.find((item) =>
          matches('variantSizes', item, where),
        );

        return Promise.resolve(row ? sizeOf(row) : null);
      }),
      findUnique: jest.fn(({ where }: { where: Where }) => {
        const row = byId('variantSizes', where.id);

        return Promise.resolve(row ? sizeOf(row) : null);
      }),
    },
    productPatch: {
      findFirst: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.patches.find((row) => matches('patches', row, where)) ?? null,
        ),
      ),
    },
    cart: {
      findUnique: jest.fn(({ where }: { where: Where }) => {
        const cart = db.carts.find((row) => row.usuarioId === where.usuarioId);

        if (!cart) return Promise.resolve(null);

        const itens = db.cartItems
          .filter((item) => item.cartId === cart.id)
          .sort((a, b) => a.id - b.id)
          .map(joinItem);

        return Promise.resolve({ ...cart, itens });
      }),
      findUniqueOrThrow: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.carts.find((row) => row.usuarioId === where.usuarioId),
        ),
      ),
      upsert: jest.fn(({ where }: { where: Where }) => {
        let cart = db.carts.find((row) => row.usuarioId === where.usuarioId);

        if (!cart) {
          cart = { id: nextId++, usuarioId: where.usuarioId };
          db.carts.push(cart);
        }

        return Promise.resolve(cart);
      }),
    },
    cartItem: {
      findFirst: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.cartItems.find((row) => matches('cartItems', row, where)) ?? null,
        ),
      ),
      findMany: jest.fn(({ where }: { where: Where }) =>
        Promise.resolve(
          db.cartItems.filter((row) => matches('cartItems', row, where)),
        ),
      ),
      create: jest.fn(({ data }: { data: Row }) => {
        const row = {
          ...data,
          id: nextId++,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        db.cartItems.push(row);

        return Promise.resolve(row);
      }),
      update: jest.fn(({ where, data }: { where: Where; data: Where }) => {
        const row = byId('cartItems', where.id);

        if (!row) {
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('not found', {
              code: 'P2025',
              clientVersion: 'test',
            }),
          );
        }

        Object.assign(row, data, { updatedAt: new Date() });

        return Promise.resolve(row);
      }),
      delete: jest.fn(({ where }: { where: Where }) => {
        db.cartItems = db.cartItems.filter((row) => row.id !== where.id);

        return Promise.resolve({});
      }),
      deleteMany: jest.fn(({ where }: { where: Where }) => {
        const before = db.cartItems.length;

        db.cartItems = db.cartItems.filter(
          (row) => !matches('cartItems', row, where),
        );

        return Promise.resolve({ count: before - db.cartItems.length });
      }),
    },
    $transaction: jest.fn(),
  };

  prisma.$transaction.mockImplementation(
    (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );

  return { db, prisma };
}

/* ------------------------------------------------------------------ */

type CartItemBody = {
  id: number;
  productId: number;
  variantId: number;
  productSizeId: number;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  patchId: number | null;
  patch: { id: number; nome: string; preco: number } | null;
  personalizacao: boolean;
  patchNome: string | null;
  patchNumero: string | null;
  tamanho: { nome: string };
  variant: { nome: string };
  modoVenda: string;
  prazoDias: number | null;
  aceitaEncomenda: boolean;
  product: { nome: string } | null;
  estoqueDisponivel: number | null;
  indisponivel: boolean;
  valorUnitarioAtual: number | null;
  valorTotalAtual: number | null;
  precoAlterado: boolean;
};

type CartBody = {
  id: number | null;
  items: CartItemBody[];
  quantidadeTotal: number;
  subtotal: number;
  subtotalAtual: number | null;
};

// Item base válido: Camisa A, versão 10 (R$ 100), tamanho M sem encomenda
const ITEM = { productId: 1, variantId: 10, productSizeId: 100 };
// Versão 14: tamanhos que aceitam encomenda (personalização permitida)
const ITEM_SE = { productId: 1, variantId: 14, productSizeId: 106 };

describe('Carrinho (/cart)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let store: ReturnType<typeof createDatabase>;

  const auth = (email: string) => {
    const user = USERS[email];

    return `Bearer ${jwt.sign({ sub: user.id, email, perfil: user.perfil, tv: 0 })}`;
  };

  const server = () => request(app.getHttpServer());

  const add = (body: object, email = CLIENTE) =>
    server().post('/cart/items').set('Authorization', auth(email)).send(body);

  const update = (id: number, body: object, email = CLIENTE) =>
    server()
      .patch(`/cart/items/${id}`)
      .set('Authorization', auth(email))
      .send(body);

  const getCart = async (email = CLIENTE) =>
    (await server().get('/cart').set('Authorization', auth(email)).expect(200))
      .body as CartBody;

  const cartOf = (response: request.Response) => response.body as CartBody;

  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;

  beforeEach(async () => {
    store = createDatabase();

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [CartController],
      providers: [
        JwtStrategy,
        CartItemRulesValidator,
        FindCartService,
        AddCartItemService,
        UpdateCartItemService,
        RemoveCartItemService,
        ClearCartService,
        // Cálculo de preço real (o mesmo da página de produto)
        PriceCalculationService,
        {
          provide: StoreSettingsService,
          useValue: {
            getPersonalizationPrice: () => Promise.resolve(PERSONALIZACAO),
            getSpecialSizePrice: () => Promise.resolve(TAMANHO_ESPECIAL),
          },
        },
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

  /* ---------------------------- autenticação ---------------------------- */

  describe('sem autenticação', () => {
    it.each([
      ['get', '/cart'],
      ['post', '/cart/items'],
      ['patch', '/cart/items/1'],
      ['delete', '/cart/items/1'],
      ['delete', '/cart'],
    ] as const)('%s %s → 401', async (method, url) => {
      await server()[method](url).send(ITEM).expect(401);
      expect(store.db.carts).toHaveLength(0);
      expect(store.db.cartItems).toHaveLength(0);
    });

    it('token inválido → 401', async () => {
      await server()
        .get('/cart')
        .set('Authorization', 'Bearer invalido')
        .expect(401);
    });
  });

  describe.each([
    ['CUSTOMER', CLIENTE],
    ['ADMIN', ADMIN],
  ])('%s pode usar o carrinho', (_perfil, email) => {
    it('carrinho vazio, adiciona, altera e remove', async () => {
      expect(await getCart(email)).toEqual({
        id: null,
        items: [],
        quantidadeTotal: 0,
        subtotal: 0,
        subtotalAtual: 0,
      });

      const added = cartOf(
        await add({ ...ITEM, quantidade: 2 }, email).expect(201),
      );
      expect(added.items).toHaveLength(1);
      expect(store.db.carts).toEqual([
        expect.objectContaining({ usuarioId: USERS[email].id }),
      ]);

      const itemId = added.items[0].id;
      const updated = cartOf(
        await update(itemId, { quantidade: 1 }, email).expect(200),
      );
      expect(updated.items[0].quantidade).toBe(1);

      const removed = cartOf(
        await server()
          .delete(`/cart/items/${itemId}`)
          .set('Authorization', auth(email))
          .expect(200),
      );
      expect(removed.items).toEqual([]);
    });
  });

  /* ------------------------------ adicionar ----------------------------- */

  describe('adicionar item', () => {
    it('produto válido: preço calculado no servidor e resposta completa', async () => {
      const cart = cartOf(await add({ ...ITEM, quantidade: 2 }).expect(201));
      const [item] = cart.items;

      expect(item).toMatchObject({
        productId: 1,
        variantId: 10,
        productSizeId: 100,
        quantidade: 2,
        valorUnitario: 100,
        valorTotal: 200,
        patchId: null,
        patch: null,
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
        tamanho: { nome: 'M' },
        variant: { nome: 'Torcedor' },
        product: { nome: 'Camisa A' },
        modoVenda: 'PRONTA_ENTREGA',
        prazoDias: null,
        aceitaEncomenda: false,
        estoqueDisponivel: 3,
      });
      expect(cart).toMatchObject({ quantidadeTotal: 2, subtotal: 200 });
      expect(store.db.cartItems[0]).toMatchObject({
        valorUnitario: 100,
        valorTotal: 200,
      });
    });

    it('quantidade padrão é 1', async () => {
      const cart = cartOf(await add(ITEM).expect(201));

      expect(cart.items[0].quantidade).toBe(1);
    });

    it('cliente não consegue enviar valorUnitario/valorTotal (400)', async () => {
      await add({ ...ITEM, valorUnitario: 1, valorTotal: 1 }).expect(400);
      expect(store.db.cartItems).toHaveLength(0);
    });

    it('cliente não consegue enviar usuarioId/cartId (400)', async () => {
      await add({ ...ITEM, usuarioId: 30 }).expect(400);
      await add({ ...ITEM, cartId: 99 }).expect(400);
      expect(store.db.carts).toHaveLength(0);
    });

    it.each([
      [
        'produto inexistente',
        { productId: 999 },
        404,
        'Produto não encontrado.',
      ],
      ['produto excluído', { productId: 3 }, 404, 'Produto não encontrado.'],
      [
        'produto inativo',
        { productId: 4, variantId: 40, productSizeId: 400 },
        409,
        'Este produto não está disponível.',
      ],
      [
        'variante inexistente',
        { variantId: 999 },
        404,
        'Oferta não encontrada para este produto.',
      ],
      [
        'variante de outro produto',
        { variantId: 20 },
        404,
        'Oferta não encontrada para este produto.',
      ],
      [
        'variante inativa',
        { variantId: 12 },
        409,
        'Esta oferta não está disponível.',
      ],
      [
        'variante sem preço',
        { variantId: 13, productSizeId: 105 },
        409,
        'Esta oferta ainda não possui preço.',
      ],
      [
        'tamanho inexistente',
        { productSizeId: 999 },
        404,
        'Tamanho não encontrado para esta oferta.',
      ],
      [
        'tamanho de outra variante',
        { productSizeId: 200 },
        404,
        'Tamanho não encontrado para esta oferta.',
      ],
      [
        'tamanho desativado',
        { productSizeId: 104 },
        409,
        'Este tamanho não está disponível.',
      ],
      [
        'patch inexistente',
        { patchId: 9999 },
        404,
        'Patch não encontrado para esta oferta.',
      ],
      [
        'patch de outra variante',
        { patchId: 1002 },
        404,
        'Patch não encontrado para esta oferta.',
      ],
      [
        'patch inativo',
        { patchId: 1001 },
        409,
        'Este patch não está disponível.',
      ],
    ])('%s → %i', async (_caso, override, status, message) => {
      const response = await add({ ...ITEM, ...override }).expect(status);

      expect(messageOf(response)).toBe(message);
      expect(store.db.cartItems).toHaveLength(0);
    });

    it.each([
      ['quantidade 0', { quantidade: 0 }],
      ['quantidade negativa', { quantidade: -1 }],
      ['quantidade acima de 99', { quantidade: 100 }],
      ['quantidade decimal', { quantidade: 1.5 }],
      ['productSizeId ausente', { productSizeId: undefined }],
      ['productId texto', { productId: 'abc' }],
      ['personalizacao não booleana', { personalizacao: 'sim' }],
      ['número com letras', { personalizacao: true, patchNumero: '1a' }],
      ['número com 3 dígitos', { personalizacao: true, patchNumero: '100' }],
      [
        'nome com mais de 20 caracteres',
        { personalizacao: true, patchNome: 'A'.repeat(21) },
      ],
    ])('payload inválido: %s → 400', async (_caso, override) => {
      await add({ ...ITEM, ...override }).expect(400);
      expect(store.db.cartItems).toHaveLength(0);
    });
  });

  /* ------------------------- preço / adicionais ------------------------- */

  describe('preço', () => {
    it('patch: soma o preço do ProductPatch', async () => {
      const [item] = cartOf(
        await add({ ...ITEM, patchId: 1000 }).expect(201),
      ).items;

      expect(item).toMatchObject({
        valorUnitario: 125,
        valorTotal: 125,
        patchId: 1000,
        patch: { id: 1000, nome: 'Libertadores', preco: 25 },
      });
    });

    it('personalização false: sem adicional e sem nome/número', async () => {
      const [item] = cartOf(
        await add({ ...ITEM, personalizacao: false }).expect(201),
      ).items;

      expect(item).toMatchObject({
        valorUnitario: 100,
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
      });
    });

    it('personalização false com nome/número → 400', async () => {
      const response = await add({
        ...ITEM,
        personalizacao: false,
        patchNome: 'LUCAS',
      }).expect(400);

      expect(messageOf(response)).toBe(
        'Nome e número na camisa só podem ser informados com personalização.',
      );
      await add({ ...ITEM, patchNumero: '10' }).expect(400);
    });

    it('personalização true: soma o adicional configurado e guarda nome/número', async () => {
      const [item] = cartOf(
        await add({
          ...ITEM_SE,
          personalizacao: true,
          patchNome: '  LUCAS ',
          patchNumero: '10',
        }).expect(201),
      ).items;

      expect(item).toMatchObject({
        valorUnitario: 100 + PERSONALIZACAO,
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
      });
    });

    it('personalização true sem nome/número é permitida', async () => {
      const [item] = cartOf(
        await add({ ...ITEM_SE, personalizacao: true }).expect(201),
      ).items;

      expect(item).toMatchObject({
        valorUnitario: 135,
        patchNome: null,
        patchNumero: null,
      });
    });

    it('nome/número vazios são tratados como ausentes', async () => {
      const [item] = cartOf(
        await add({
          ...ITEM_SE,
          personalizacao: true,
          patchNome: '  ',
          patchNumero: '',
        }).expect(201),
      ).items;

      expect(item).toMatchObject({ patchNome: null, patchNumero: null });
    });

    it('adicional de tamanho especial (2G)', async () => {
      const [item] = cartOf(
        await add({ ...ITEM, productSizeId: 101 }).expect(201),
      ).items;

      expect(item.valorUnitario).toBe(
        Number((100 + TAMANHO_ESPECIAL).toFixed(2)),
      );
    });

    it('todos os adicionais juntos e valorTotal = unitário × quantidade', async () => {
      const [item] = cartOf(
        await add({
          ...ITEM_SE,
          productSizeId: 107,
          patchId: 1004,
          personalizacao: true,
          patchNome: 'PEDRO',
          patchNumero: '7',
          quantidade: 3,
        }).expect(201),
      ).items;

      const unit = Number(
        (100 + TAMANHO_ESPECIAL + 25 + PERSONALIZACAO).toFixed(2),
      );

      expect(item.valorUnitario).toBe(unit);
      expect(item.valorTotal).toBe(Number((unit * 3).toFixed(2)));
    });

    it('PATCH não aceita valorUnitario/valorTotal do cliente (400)', async () => {
      const [item] = cartOf(await add(ITEM).expect(201)).items;

      await update(item.id, { valorUnitario: 1 }).expect(400);
      await update(item.id, { valorTotal: 1 }).expect(400);
      expect(store.db.cartItems[0]).toMatchObject({
        valorUnitario: 100,
        valorTotal: 100,
      });
    });

    it('recalcula o valor ao alterar a quantidade (usa o preço atual)', async () => {
      const [item] = cartOf(await add(ITEM).expect(201)).items;

      // preço da oferta mudou depois da inclusão
      store.db.variants.find((variant) => variant.id === 10)!.preco = 110;

      const [updated] = cartOf(
        await update(item.id, { quantidade: 3 }).expect(200),
      ).items;

      expect(updated).toMatchObject({
        quantidade: 3,
        valorUnitario: 110,
        valorTotal: 330,
      });
    });
  });

  /* ----------------------- preço atual (GET /cart) ---------------------- */

  describe('preço atual', () => {
    const variant10 = () => store.db.variants.find((row) => row.id === 10)!;

    it('sem alteração: atual = gravado e precoAlterado false', async () => {
      await add({ ...ITEM, quantidade: 2 }).expect(201);

      const cart = await getCart();

      expect(cart.items[0]).toMatchObject({
        valorUnitario: 100,
        valorTotal: 200,
        valorUnitarioAtual: 100,
        valorTotalAtual: 200,
        precoAlterado: false,
      });
      expect(cart).toMatchObject({ subtotal: 200, subtotalAtual: 200 });
    });

    it('preço alterado: valores atuais novos; gravados (valorTotal/subtotal) preservados', async () => {
      await add({ ...ITEM, quantidade: 2 }).expect(201);
      variant10().preco = 110; // mudou depois da inclusão

      const cart = await getCart();

      expect(cart.items[0]).toMatchObject({
        valorUnitario: 100,
        valorTotal: 200,
        valorUnitarioAtual: 110,
        valorTotalAtual: 220,
        precoAlterado: true,
      });
      expect(cart).toMatchObject({ subtotal: 200, subtotalAtual: 220 });

      // GET não grava nada: o valor no carrinho continua o antigo
      expect((await getCart()).items[0].valorUnitario).toBe(100);
    });

    it('preço atual usa o cálculo oficial completo (tamanho especial + patch + personalização)', async () => {
      await add({
        ...ITEM_SE,
        productSizeId: 107,
        patchId: 1004,
        personalizacao: true,
        patchNome: 'PEDRO',
        patchNumero: '7',
        quantidade: 3,
      }).expect(201);
      store.db.patches.find((row) => row.id === 1004)!.preco = 30;

      const [item] = (await getCart()).items;
      const antes = Number(
        (100 + TAMANHO_ESPECIAL + 25 + PERSONALIZACAO).toFixed(2),
      );
      const atual = Number(
        (100 + TAMANHO_ESPECIAL + 30 + PERSONALIZACAO).toFixed(2),
      );

      expect(item).toMatchObject({
        valorUnitario: antes,
        valorUnitarioAtual: atual,
        valorTotalAtual: Number((atual * 3).toFixed(2)),
        precoAlterado: true,
      });
    });

    it('subtotalAtual soma os valores atuais de todas as linhas', async () => {
      await add({ ...ITEM, quantidade: 2 }).expect(201);
      await add({ ...ITEM, variantId: 11, productSizeId: 102 }).expect(201);
      variant10().preco = 110;

      const cart = await getCart();

      expect(cart.subtotal).toBe(350); // 200 + 150 gravados
      expect(cart.subtotalAtual).toBe(370); // 220 + 150 atuais
      expect(cart.items.map((item) => item.precoAlterado)).toEqual([
        true,
        false,
      ]);
    });

    it('item indisponível: valores atuais null e subtotalAtual null; gravados preservados', async () => {
      await add({ ...ITEM, quantidade: 2 }).expect(201);
      variant10().ativo = false;

      const cart = await getCart();

      expect(cart.items[0]).toMatchObject({
        indisponivel: true,
        valorUnitario: 100,
        valorTotal: 200,
        valorUnitarioAtual: null,
        valorTotalAtual: null,
        precoAlterado: false,
      });
      expect(cart).toMatchObject({ subtotal: 200, subtotalAtual: null });
    });

    it('impossível recalcular (oferta sem preço): valores atuais null', async () => {
      await add(ITEM).expect(201);
      variant10().preco = null;

      const cart = await getCart();

      expect(cart.items[0]).toMatchObject({
        valorUnitario: 100,
        valorUnitarioAtual: null,
        valorTotalAtual: null,
        precoAlterado: false,
      });
      expect(cart.subtotalAtual).toBeNull();
    });

    it('respostas de adicionar/alterar/remover também trazem os valores atuais', async () => {
      const added = cartOf(await add({ ...ITEM, quantidade: 2 }).expect(201));
      expect(added.items[0]).toMatchObject({
        valorUnitarioAtual: 100,
        precoAlterado: false,
      });
      expect(added.subtotalAtual).toBe(200);

      variant10().preco = 110;
      await add({ ...ITEM, variantId: 11, productSizeId: 102 }).expect(201);

      const [linha] = (await getCart()).items;
      const removed = cartOf(
        await server()
          .delete(`/cart/items/${linha.id}`)
          .set('Authorization', auth(CLIENTE))
          .expect(200),
      );
      expect(removed.subtotalAtual).toBe(150);
    });
  });

  /* ------------------------------- estoque ------------------------------ */

  describe('estoque', () => {
    it('pronta entrega respeita o disponível (quantidade − reservado)', async () => {
      // M: 5 − 2 reservados = 3
      await add({ ...ITEM, quantidade: 3 }).expect(201);

      const response = await add({ ...ITEM, quantidade: 1 }).expect(409);

      expect(messageOf(response)).toBe(
        'Estoque insuficiente para o tamanho M. Disponível: 3 (já no carrinho: 3).',
      );
      expect(store.db.cartItems[0].quantidade).toBe(3);
    });

    it('estoque considera o reservado (4 > 3 disponíveis)', async () => {
      const response = await add({ ...ITEM, quantidade: 4 }).expect(409);

      expect(messageOf(response)).toBe(
        'Estoque insuficiente para o tamanho M. Disponível: 3.',
      );
    });

    it('estoque soma linhas diferentes do mesmo tamanho', async () => {
      await add({ ...ITEM, quantidade: 2 }).expect(201);

      const response = await add({
        ...ITEM,
        quantidade: 2,
        patchId: 1000,
      }).expect(409);

      expect(messageOf(response)).toBe(
        'Estoque insuficiente para o tamanho M. Disponível: 3 (já no carrinho: 2).',
      );
    });

    it('tamanho sem estoque (pronta entrega) → 409', async () => {
      const response = await add({ ...ITEM, productSizeId: 103 }).expect(409);

      expect(messageOf(response)).toBe(
        'Sem estoque disponível para o tamanho P.',
      );
    });

    it('sob encomenda ignora estoque e permite até 99', async () => {
      const [item] = cartOf(
        await add({
          productId: 1,
          variantId: 11,
          productSizeId: 102,
          quantidade: 99,
        }).expect(201),
      ).items;

      expect(item).toMatchObject({ quantidade: 99, valorTotal: 150 * 99 });
      expect(item.estoqueDisponivel).toBeNull();

      const response = await add({
        productId: 1,
        variantId: 11,
        productSizeId: 102,
        quantidade: 1,
      }).expect(409);
      expect(messageOf(response)).toBe('A quantidade máxima por item é 99.');
    });

    it('update considera a quantidade do próprio item', async () => {
      const [item] = cartOf(
        await add({ ...ITEM, quantidade: 2 }).expect(201),
      ).items;

      // 3 disponíveis: a linha pode ir de 2 para 3, mas não para 4
      await update(item.id, { quantidade: 3 }).expect(200);
      await update(item.id, { quantidade: 4 }).expect(409);
      expect(store.db.cartItems[0].quantidade).toBe(3);
    });

    it('update com quantidade 0 → 400', async () => {
      const [item] = cartOf(await add(ITEM).expect(201)).items;

      await update(item.id, { quantidade: 0 }).expect(400);
    });

    it('carrinho não altera estoque/reservado', async () => {
      await add({ ...ITEM, quantidade: 3 }).expect(201);

      expect(
        store.db.stocks.find((stock) => stock.variantSizeId === 100),
      ).toMatchObject({ quantidade: 5, reservado: 2 });
    });
  });

  /* ----------------------------- agrupamento ---------------------------- */

  describe('agrupamento de linhas', () => {
    it('mesmo item soma a quantidade na mesma linha', async () => {
      await add(ITEM).expect(201);
      const cart = cartOf(await add({ ...ITEM, quantidade: 2 }).expect(201));

      expect(cart.items).toHaveLength(1);
      expect(cart.items[0]).toMatchObject({ quantidade: 3, valorTotal: 300 });
    });

    it('personalização diferente cria outra linha', async () => {
      await add(ITEM_SE).expect(201);
      const cart = cartOf(
        await add({ ...ITEM_SE, personalizacao: true }).expect(201),
      );

      expect(cart.items).toHaveLength(2);
    });

    it('nome diferente cria outra linha; nome igual soma', async () => {
      await add({
        ...ITEM_SE,
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
      }).expect(201);
      await add({
        ...ITEM_SE,
        personalizacao: true,
        patchNome: 'PEDRO',
        patchNumero: '7',
      }).expect(201);
      const cart = cartOf(
        await add({
          ...ITEM_SE,
          personalizacao: true,
          patchNome: 'LUCAS',
          patchNumero: '10',
        }).expect(201),
      );

      expect(
        cart.items.map((item) => [item.patchNome, item.quantidade]),
      ).toEqual([
        ['LUCAS', 2],
        ['PEDRO', 1],
      ]);
    });

    it('patch diferente cria outra linha', async () => {
      await add({ ...ITEM, patchId: 1000 }).expect(201);
      await add({ ...ITEM, patchId: 1003 }).expect(201);
      const cart = cartOf(await add(ITEM).expect(201));

      expect(cart.items.map((item) => item.patchId)).toEqual([
        1000,
        1003,
        null,
      ]);
    });

    it('tamanho diferente cria outra linha', async () => {
      await add(ITEM).expect(201);
      const cart = cartOf(
        await add({ ...ITEM, productSizeId: 101 }).expect(201),
      );

      expect(cart.items).toHaveLength(2);
    });
  });

  /* ------------ tamanho oferecido × estoque × disponibilidade ----------- */

  describe('tamanho oferecido × estoque físico × disponibilidade', () => {
    const stockOf = (variantSizeId: number) =>
      store.db.stocks.find((row) => row.variantSizeId === variantSizeId)!;

    it('1/8. sob encomenda + tamanho oferecido + estoque 0 → pode comprar (estoque não bloqueia)', async () => {
      expect(stockOf(102)).toMatchObject({ quantidade: 0, reservado: 0 });

      const [item] = cartOf(
        await add({
          productId: 1,
          variantId: 11,
          productSizeId: 102,
          quantidade: 5,
        }).expect(201),
      ).items;

      expect(item).toMatchObject({ productSizeId: 102, quantidade: 5 });
      expect(stockOf(102)).toMatchObject({ quantidade: 0, reservado: 0 });
    });

    it('2. aceita encomenda + estoque positivo → 2 pronta entrega + 3 sob encomenda', async () => {
      const { items } = cartOf(
        await add({ ...ITEM_SE, productSizeId: 107, quantidade: 5 }).expect(
          201,
        ),
      );

      expect(
        items.map((i) => [i.productSizeId, i.modoVenda, i.quantidade]),
      ).toEqual([
        [107, 'PRONTA_ENTREGA', 2],
        [107, 'SOB_ENCOMENDA', 3],
      ]);
      // Carrinho não mexe no estoque físico
      expect(stockOf(107)).toMatchObject({ quantidade: 2, reservado: 0 });
    });

    it('3. pronta entrega + tamanho oferecido + estoque 0 → não pode comprar (409)', async () => {
      const response = await add({ ...ITEM, productSizeId: 103 }).expect(409);

      expect(messageOf(response)).toBe(
        'Sem estoque disponível para o tamanho P.',
      );
      expect(store.db.cartItems).toHaveLength(0);
    });

    it('4. pronta entrega + estoque positivo → pode comprar até o disponível', async () => {
      // M: 5 em estoque, 2 reservados → 3 disponíveis
      await add({ ...ITEM, quantidade: 3 }).expect(201);
      await add({ ...ITEM, quantidade: 1 }).expect(409);

      expect(store.db.cartItems[0]).toMatchObject({ quantidade: 3 });
    });

    it('5. tamanho que a versão não oferece (sem ProductVariantSize) → 404', async () => {
      // 200 existe, mas pertence a outra versão; 999 não existe
      for (const productSizeId of [200, 999]) {
        const response = await add({ ...ITEM, productSizeId }).expect(404);

        expect(messageOf(response)).toBe(
          'Tamanho não encontrado para esta oferta.',
        );
      }
      expect(store.db.cartItems).toHaveLength(0);
    });
  });

  /* --------------- modo de venda calculado por tamanho --------------- */

  describe('modo de venda por tamanho (estoque + aceitaEncomenda)', () => {
    const lines = (cart: CartBody) =>
      cart.items.map((i) => [i.productSizeId, i.modoVenda, i.quantidade]);
    const G = { productId: 1, variantId: 10, productSizeId: 110 };

    it('tamanho com estoque + aceitaEncomenda → pronta entrega', async () => {
      const cart = cartOf(await add({ ...G, quantidade: 2 }).expect(201));

      expect(lines(cart)).toEqual([[110, 'PRONTA_ENTREGA', 2]]);
      expect(cart.items[0]).toMatchObject({
        prazoDias: null,
        estoqueDisponivel: 2,
        aceitaEncomenda: true,
      });
    });

    it('tamanho sem estoque + aceitaEncomenda → sob encomenda, com o prazo da versão', async () => {
      const cart = cartOf(
        await add({ productId: 1, variantId: 11, productSizeId: 102 }).expect(
          201,
        ),
      );

      expect(lines(cart)).toEqual([[102, 'SOB_ENCOMENDA', 1]]);
      expect(cart.items[0]).toMatchObject({
        prazoDias: 30,
        estoqueDisponivel: null,
      });
    });

    it('tamanho sem estoque + sem aceitaEncomenda → esgotado (409)', async () => {
      const response = await add({ ...ITEM, productSizeId: 103 }).expect(409);

      expect(messageOf(response)).toBe(
        'Sem estoque disponível para o tamanho P.',
      );
    });

    it('quantidade maior que o estoque divide PE + SE (sem transformar tudo em encomenda)', async () => {
      const cart = cartOf(await add({ ...G, quantidade: 3 }).expect(201));

      expect(lines(cart)).toEqual([
        [110, 'PRONTA_ENTREGA', 2],
        [110, 'SOB_ENCOMENDA', 1],
      ]);
      expect(cart.items[1]).toMatchObject({ prazoDias: null });
    });

    it('mesma variante/tamanho em duas linhas (PE e SE); novas unidades vão para a SE quando o estoque já está no carrinho', async () => {
      await add({ ...G, quantidade: 2 }).expect(201);
      const cart = cartOf(await add({ ...G, quantidade: 2 }).expect(201));

      expect(lines(cart)).toEqual([
        [110, 'PRONTA_ENTREGA', 2],
        [110, 'SOB_ENCOMENDA', 2],
      ]);
    });

    it('personalização num tamanho com estoque + aceitaEncomenda → linha sob encomenda (não consome estoque)', async () => {
      const cart = cartOf(
        await add({
          ...G,
          personalizacao: true,
          patchNome: 'SILVA',
          patchNumero: '9',
        }).expect(201),
      );

      expect(lines(cart)).toEqual([[110, 'SOB_ENCOMENDA', 1]]);
      // O estoque físico continua livre para pronta entrega
      const semPersonalizacao = cartOf(
        await add({ ...G, quantidade: 2 }).expect(201),
      );
      expect(lines(semPersonalizacao)).toEqual([
        [110, 'SOB_ENCOMENDA', 1],
        [110, 'PRONTA_ENTREGA', 2],
      ]);
    });

    it('ligar a personalização (PATCH) passa a linha PE para SE quando o tamanho aceita encomenda', async () => {
      const [item] = cartOf(
        await add({ ...G, quantidade: 2 }).expect(201),
      ).items;

      const cart = cartOf(
        await update(item.id, {
          personalizacao: true,
          patchNome: 'SILVA',
        }).expect(200),
      );

      expect(lines(cart)).toEqual([[110, 'SOB_ENCOMENDA', 2]]);
      expect(cart.items[0]).toMatchObject({
        id: item.id,
        personalizacao: true,
        patchNome: 'SILVA',
        valorUnitario: 100 + PERSONALIZACAO,
      });
    });

    it('desligar a personalização volta a usar o estoque (PE primeiro)', async () => {
      const [item] = cartOf(
        await add({ ...G, quantidade: 3, personalizacao: true }).expect(201),
      ).items;

      const cart = cartOf(
        await update(item.id, { personalizacao: false }).expect(200),
      );

      expect(lines(cart)).toEqual([
        [110, 'SOB_ENCOMENDA', 1],
        [110, 'PRONTA_ENTREGA', 2],
      ]);
    });

    it('personalização continua bloqueada quando o tamanho não aceita encomenda', async () => {
      const response = await add({ ...ITEM, personalizacao: true }).expect(400);

      expect(messageOf(response)).toBe(
        'Personalização disponível somente para produtos sob encomenda.',
      );
    });

    it('aumentar a quantidade de uma linha PE além do estoque cria a parte SE', async () => {
      const [item] = cartOf(await add(G).expect(201)).items;

      const cart = cartOf(await update(item.id, { quantidade: 4 }).expect(200));

      expect(lines(cart)).toEqual([
        [110, 'PRONTA_ENTREGA', 2],
        [110, 'SOB_ENCOMENDA', 2],
      ]);
    });

    it('ProductVariant.disponibilidade (legado) não decide o modo', async () => {
      // Versão 11 está como SOB_ENCOMENDA, mas o P (108) não aceita encomenda
      const response = await add({
        productId: 1,
        variantId: 11,
        productSizeId: 108,
      }).expect(409);
      expect(messageOf(response)).toBe(
        'Sem estoque disponível para o tamanho P.',
      );

      // Versão 10 está como PRONTA_ENTREGA, mas o G aceita encomenda
      const cart = cartOf(await add({ ...G, quantidade: 3 }).expect(201));
      expect(cart.items.map((i) => i.modoVenda)).toContain('SOB_ENCOMENDA');
    });
  });

  /* ------------- personalização × disponibilidade da versão ------------- */

  describe('personalização × disponibilidade', () => {
    const NAO_PERMITIDA =
      'Personalização disponível somente para produtos sob encomenda.';

    it('1. sob encomenda + personalização → permitido', async () => {
      const [item] = cartOf(
        await add({
          ...ITEM_SE,
          personalizacao: true,
          patchNome: 'LUCAS',
          patchNumero: '10',
        }).expect(201),
      ).items;

      expect(item).toMatchObject({
        variantId: 14,
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
        valorUnitario: 100 + PERSONALIZACAO,
      });
    });

    it('2. sob encomenda sem personalização → permitido', async () => {
      const [item] = cartOf(await add(ITEM_SE).expect(201)).items;

      expect(item).toMatchObject({
        variantId: 14,
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
        valorUnitario: 100,
      });
    });

    it('3. pronta entrega sem personalização → permitido', async () => {
      const [item] = cartOf(
        await add({ ...ITEM, personalizacao: false }).expect(201),
      ).items;

      expect(item).toMatchObject({
        variantId: 10,
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
      });
    });

    it('4. pronta entrega + personalização → 400 e nada é gravado', async () => {
      const comNome = await add({
        ...ITEM,
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
      }).expect(400);
      expect(messageOf(comNome)).toBe(NAO_PERMITIDA);

      const semNome = await add({ ...ITEM, personalizacao: true }).expect(400);
      expect(messageOf(semNome)).toBe(NAO_PERMITIDA);

      // Nome/número sem personalização continuam recusados
      await add({ ...ITEM, patchNome: 'LUCAS' }).expect(400);
      await add({ ...ITEM, patchNumero: '10' }).expect(400);

      expect(store.db.cartItems).toHaveLength(0);
    });

    it('não é possível ligar a personalização num item pronta entrega (PATCH)', async () => {
      const [item] = cartOf(await add(ITEM).expect(201)).items;

      const response = await update(item.id, {
        personalizacao: true,
        patchNome: 'LUCAS',
      }).expect(400);

      expect(messageOf(response)).toBe(NAO_PERMITIDA);
      expect(store.db.cartItems[0]).toMatchObject({
        personalizacao: false,
        patchNome: null,
        valorUnitario: 100,
      });
    });

    it('item legado inconsistente: aparece no carrinho, não aceita alterações com personalização e pode ser corrigido', async () => {
      await add(ITEM).expect(201);
      Object.assign(store.db.cartItems[0], {
        personalizacao: true,
        patchNome: 'LEGADO',
        patchNumero: '9',
      });

      expect((await getCart()).items).toHaveLength(1);

      const [legado] = store.db.cartItems;
      const response = await update(legado.id, { quantidade: 2 }).expect(400);
      expect(messageOf(response)).toBe(NAO_PERMITIDA);

      const [corrigido] = cartOf(
        await update(legado.id, { personalizacao: false }).expect(200),
      ).items;
      expect(corrigido).toMatchObject({
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
        valorUnitario: 100,
      });
    });
  });

  /* ------------------------- alterar / remover ------------------------- */

  describe('alterar e remover', () => {
    it('altera opções: adiciona patch e personalização, recalculando o preço', async () => {
      const [item] = cartOf(await add(ITEM_SE).expect(201)).items;

      const [updated] = cartOf(
        await update(item.id, {
          patchId: 1004,
          personalizacao: true,
          patchNome: 'LUCAS',
          patchNumero: '10',
        }).expect(200),
      ).items;

      expect(updated).toMatchObject({
        patchId: 1004,
        personalizacao: true,
        patchNome: 'LUCAS',
        valorUnitario: 160,
      });
    });

    it('desligar a personalização limpa nome/número e o adicional', async () => {
      const [item] = cartOf(
        await add({
          ...ITEM_SE,
          personalizacao: true,
          patchNome: 'LUCAS',
          patchNumero: '10',
        }).expect(201),
      ).items;

      const [updated] = cartOf(
        await update(item.id, { personalizacao: false }).expect(200),
      ).items;

      expect(updated).toMatchObject({
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
        valorUnitario: 100,
      });
    });

    it('patchId null remove o patch', async () => {
      const [item] = cartOf(
        await add({ ...ITEM, patchId: 1000 }).expect(201),
      ).items;

      const [updated] = cartOf(
        await update(item.id, { patchId: null }).expect(200),
      ).items;

      expect(updated).toMatchObject({ patchId: null, valorUnitario: 100 });
    });

    it('alterar patch para um de outra variante → 404', async () => {
      const [item] = cartOf(await add(ITEM).expect(201)).items;

      await update(item.id, { patchId: 1002 }).expect(404);
      expect(store.db.cartItems[0].patchId).toBeNull();
    });

    it('alterar para a mesma escolha de outra linha unifica as linhas', async () => {
      await add(ITEM_SE).expect(201);
      const cart = cartOf(
        await add({ ...ITEM_SE, personalizacao: true }).expect(201),
      );
      const personalizado = cart.items.find((item) => item.personalizacao)!;

      const merged = cartOf(
        await update(personalizado.id, { personalizacao: false }).expect(200),
      );

      expect(merged.items).toHaveLength(1);
      expect(merged.items[0]).toMatchObject({
        quantidade: 2,
        personalizacao: false,
        valorTotal: 200,
      });
    });

    it('item inexistente → 404', async () => {
      await update(999, { quantidade: 1 }).expect(404);
      await server()
        .delete('/cart/items/999')
        .set('Authorization', auth(CLIENTE))
        .expect(404);
    });

    it('DELETE /cart esvazia o carrinho', async () => {
      await add(ITEM).expect(201);
      await add({ ...ITEM, productSizeId: 101 }).expect(201);

      const cart = cartOf(
        await server()
          .delete('/cart')
          .set('Authorization', auth(CLIENTE))
          .expect(200),
      );

      expect(cart.items).toEqual([]);
      expect(store.db.carts).toHaveLength(1);
    });
  });

  /* ---------------------- isolamento entre usuários --------------------- */

  describe('isolamento entre usuários', () => {
    let itemDoCliente: number;

    beforeEach(async () => {
      [{ id: itemDoCliente }] = cartOf(
        await add({ ...ITEM, quantidade: 2 }).expect(201),
      ).items;
    });

    it('um carrinho por usuário: o outro usuário vê o próprio carrinho vazio', async () => {
      expect((await getCart(OUTRO)).items).toEqual([]);

      await add(ITEM, OUTRO).expect(201);

      expect(store.db.carts.map((cart) => cart.usuarioId).sort()).toEqual([
        10, 30,
      ]);
      expect((await getCart(CLIENTE)).items[0].quantidade).toBe(2);
    });

    it('não altera item de outro usuário (404)', async () => {
      await update(itemDoCliente, { quantidade: 1 }, OUTRO).expect(404);

      expect(store.db.cartItems[0].quantidade).toBe(2);
    });

    it('não remove item de outro usuário (404)', async () => {
      await server()
        .delete(`/cart/items/${itemDoCliente}`)
        .set('Authorization', auth(OUTRO))
        .expect(404);

      expect(store.db.cartItems).toHaveLength(1);
    });

    it('esvaziar o próprio carrinho não afeta o de outro usuário', async () => {
      await server()
        .delete('/cart')
        .set('Authorization', auth(OUTRO))
        .expect(200);

      expect(store.db.cartItems).toHaveLength(1);
    });

    it('linhas iguais de usuários diferentes não se misturam', async () => {
      await add(ITEM, ADMIN).expect(201);

      expect(store.db.cartItems).toHaveLength(2);
      expect((await getCart(CLIENTE)).items[0].quantidade).toBe(2);
      expect((await getCart(ADMIN)).items[0].quantidade).toBe(1);
    });
  });
});
