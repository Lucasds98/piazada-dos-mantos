/**
 * Integração REAL do POST /orders com o PostgreSQL (transação, rollback,
 * baixa atômica e concorrência). Usa dados temporários isolados
 * (usuários e2e-order-*, produtos E2E) e remove tudo no final.
 *
 * Desativado por padrão. Para rodar:
 *   ORDER_DB_TESTS=1 npx jest src/order/create-order.db.spec.ts --runInBand
 */
import {
  INestApplication,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import {
  PerfilUsuario,
  ProductAvailability,
  ProductVariantModel,
  SleeveType,
  StockMovementType,
} from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { FindAddressService } from '../address/services/find-address.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { CartController } from '../cart/cart.controller';
import { AddCartItemService } from '../cart/services/add-cart-item.service';
import { ClearCartService } from '../cart/services/clear-cart.service';
import { FindCartService } from '../cart/services/find-cart.service';
import { RemoveCartItemService } from '../cart/services/remove-cart-item.service';
import { UpdateCartItemService } from '../cart/services/update-cart-item.service';
import { CartItemRulesValidator } from '../cart/validators/cart-item-rules.validator';
import { PrismaService } from '../prisma/prisma.service';
import { PriceCalculationService } from '../settings/price-calculation.service';
import { SettingsService } from '../settings/settings.service';
import { StoreSettingsService } from '../settings/store-settings.service';
import { UsersService } from '../users/users.service';
import { AuthTokenService } from '../auth/auth-token.service';

import { OrderController } from './order.controller';
import {
  CEP_LOCATION_RESOLVER,
  CepLocationResolver,
} from '../shipping/cep-location.resolver';
import { CalculateShippingService } from '../shipping/services/calculate-shipping.service';
import { QuoteShippingService } from '../shipping/services/quote-shipping.service';
import { ShippingRateLimiter } from '../shipping/services/shipping-rate-limiter.service';
import { ShippingSettingsService } from '../shipping/services/shipping-settings.service';
import {
  ConsultaNaoRealizadaException,
  ROUTE_DISTANCE_RESOLVER,
  RouteDistanceResolver,
} from '../shipping/route-distance.resolver';
import { ShippingConfig, normalizeCidade } from '../shipping/shipping.rules';
import { AwesomeApiCepLocationResolver } from '../shipping/providers/awesome-api-cep.resolver';
import { CachedCepLocationResolver } from '../shipping/providers/cached-cep-location.resolver';
import { ShippingController } from '../shipping/shipping.controller';
import { MailService } from '../mail/mail.service';
import { ProductVariantSizeController } from '../product-variant-size/product-variant-size.controller';
import { CreateProductVariantSizeService } from '../product-variant-size/services/create-product-variant-size.service';
import { DeleteProductVariantSizeService } from '../product-variant-size/services/delete-product-variant-size.service';
import { FindProductVariantSizeService } from '../product-variant-size/services/find-product-variant-size.service';
import { UpdateProductVariantSizeService } from '../product-variant-size/services/update-product-variant-size.service';
import { FindStockService } from '../stock/services/find-stock.service';
import { StockMovementService } from '../stock/services/stock-movement.service';
import { StockController } from '../stock/stock.controller';
import { CorrectTrackingEventService } from './services/correct-tracking-event.service';
import { CreateOrderService } from './services/create-order.service';
import { FindOrderService } from './services/find-order.service';
import { OrderCodeService } from './services/order-code.service';
import { RegisterTrackingEventService } from './services/register-tracking-event.service';
import { UpdateCarrierTrackingService } from './services/update-carrier-tracking.service';
import { UpdateOrderStatusService } from './services/update-order-status.service';
import { toCents } from '../payment/infinitepay/infinitepay.amount';
import { InfinitePayClient } from '../payment/infinitepay/infinitepay.client';
import { ConfirmPaymentService } from '../payment/services/confirm-payment.service';
import {
  CreateCheckoutService,
  PEDIDO_SEM_PAGAMENTO,
} from '../payment/services/create-checkout.service';
import { ExpireOrdersService } from '../payment/services/expire-orders.service';
import { CancelOrderService } from './services/cancel-order.service';
import { OrderCancellationService } from './services/order-cancellation.service';

const describeDb =
  process.env.ORDER_DB_TESTS === '1' ? describe : describe.skip;

// Token assinado no teste; o JwtStrategy busca o usuário real no banco
process.env.JWT_SECRET = 'segredo-de-teste-pedidos';

const STAMP = Date.now();
const TAG = `e2e-order-${STAMP}`;

type OrderBody = {
  id: number;
  codigo: string;
  status: string;
  subtotal: number;
  desconto: number;
  frete: number;
  total: number;
  enderecoId: number | null;
  precosAtualizados: boolean;
  entrega: Record<string, string | null>;
  itens: {
    productSizeId: number;
    nomeProduto: string;
    variante: string;
    tamanho: string;
    sku: string;
    imagem: string | null;
    quantidade: number;
    precoUnitario: number;
    subtotal: number;
    patchId: number | null;
    nomePatch: string | null;
    precoPatch: number | null;
    personalizacao: boolean;
    patchNome: string | null;
    patchNumero: string | null;
    modoVenda: string;
    prazoDias: number | null;
  }[];
  historico: { status: string; descricao: string }[];
  pagamento: { metodo: string; status: string; valor: number };
};

describeDb('POST /orders — integração real com o banco', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  // Ids dos dados temporários
  const mail = { sendOrderTrackingEmail: jest.fn() };

  // InfinitePay SIMULADA: nenhuma chamada sai do ambiente de teste
  const infinitePay = {
    settings: {
      apiUrl: 'https://infinitepay.invalid',
      handle: 'loja-ficticia',
      apiKey: 'inchk_chave_ficticia_de_teste',
      singlePayment: false,
      webhookUrl: 'https://loja.invalid/api/payments/infinitepay/webhook',
      frontendUrl: 'https://loja.invalid',
      timeoutMs: 1000,
    },
    canCreateLinks: true,
    createLink: jest.fn(),
    paymentCheck: jest.fn(),
  };

  const users: Record<'a' | 'b' | 'admin', { id: number; email: string }> =
    {} as never;
  const addresses: Record<'a' | 'b' | 'admin', number> = {} as never;
  const productIds: number[] = [];
  const variantIds: number[] = [];
  const pvs: Record<string, number> = {};
  let patchId: number;
  let vPronta: number;
  let vEncomenda: number;
  let vSnap: number;
  let vMisto: number;
  // Pronta entrega dedicada (concorrência, cancelamento e pagamento)
  let vConc: number;
  let pConc: number;
  let pPronta: number;
  let pMisto: number;
  let pEncomenda: number;
  let pSnap: number;
  let personalizacaoPreco: number;
  let tamanhoEspecialPreco: number;
  let baseline: Record<string, string>;

  /*
   * Frete nos testes:
   *   - 'fake'   : configuração e localização de CEP controladas pelo teste;
   *   - 'real'   : configuração lida do Setting real do banco;
   *   - 'missing': simula configuração ausente.
   * Com SHIPPING_LIVE_TESTS=1, o bloco "provedor real" usa a AwesomeAPI.
   * Por padrão o limite de frete grátis é 0 para os testes de pedido medirem
   * só o pedido.
   */
  const ORIGEM_CEP = '83321090';
  const COBERTURA = [
    'Curitiba',
    'Pinhais',
    'Colombo',
    'Araucária',
    'Campo Largo',
    'Campo Magro',
    'Almirante Tamandaré',
    'São José dos Pinhais',
    'Piraquara',
    'Quatro Barras',
    'Fazenda Rio Grande',
  ];
  const REGRA_COMERCIAL: ShippingConfig = {
    freteGratisAtivo: true,
    freteGratisAcimaDe: 300,
    faixa1MaxKm: 7,
    faixa1Valor: 10,
    faixa2MaxKm: 10,
    faixa2Valor: 15,
    faixa3MaxKm: 25,
    faixa3Valor: 20,
    origemCep: ORIGEM_CEP,
    origemEndereco: 'Rua de Teste, 1, Pinhais/PR',
    cidadesCobertura: COBERTURA.map(normalizeCidade),
  };
  const shipping = {
    mode: 'fake' as 'fake' | 'real' | 'missing',
    config: { ...REGRA_COMERCIAL, freteGratisAcimaDe: 0 } as ShippingConfig,
    destinoKm: 5,
    destinoCidade: 'Curitiba',
    providerError: null as Error | null,
    rotaError: null as Error | null,
    live: null as CepLocationResolver | null,
    consultados: [] as string[],
  };
  const ORIGEM = { latitude: -25.4447, longitude: -49.174 };
  const cepResolver: CepLocationResolver = {
    locate: (cep: string) => {
      shipping.consultados.push(cep);

      if (shipping.live) return shipping.live.locate(cep);
      if (shipping.providerError) return Promise.reject(shipping.providerError);

      return Promise.resolve(
        cep === ORIGEM_CEP
          ? { ...ORIGEM, cidade: 'Pinhais', uf: 'PR' }
          : {
              latitude: ORIGEM.latitude + shipping.destinoKm / 111.195,
              longitude: ORIGEM.longitude,
              cidade: shipping.destinoCidade,
              uf: 'PR',
            },
      );
    },
  };

  // Rota SIMULADA: nenhuma chamada ao Google sai do ambiente de teste
  const routeResolver: RouteDistanceResolver = {
    distanceMeters: () =>
      shipping.rotaError
        ? Promise.reject(shipping.rotaError)
        : Promise.resolve(Math.round(shipping.destinoKm * 1000)),
  };

  /** Contagens e somas globais: precisam voltar ao valor inicial no fim. */
  async function snapshotDb() {
    const [
      usuarios,
      addressesCount,
      orders,
      orderItems,
      orderHistory,
      payments,
      products,
      variants,
      variantSizes,
      stocks,
      stockSum,
      movements,
      carts,
      cartItems,
      patches,
      favorites,
      trackingEvents,
    ] = await Promise.all([
      prisma.usuario.count(),
      prisma.address.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.orderHistory.count(),
      prisma.payment.count(),
      prisma.product.count(),
      prisma.productVariant.count(),
      prisma.productVariantSize.count(),
      prisma.stock.count(),
      prisma.stock.aggregate({ _sum: { quantidade: true, reservado: true } }),
      prisma.stockMovement.count(),
      prisma.cart.count(),
      prisma.cartItem.count(),
      prisma.productPatch.count(),
      prisma.favorite.count(),
      prisma.orderTrackingEvent.count(),
    ]);

    return {
      usuarios: String(usuarios),
      addresses: String(addressesCount),
      orders: String(orders),
      orderItems: String(orderItems),
      orderHistory: String(orderHistory),
      payments: String(payments),
      products: String(products),
      variants: String(variants),
      variantSizes: String(variantSizes),
      stocks: `${stocks} (${stockSum._sum.quantidade ?? 0}/${stockSum._sum.reservado ?? 0})`,
      movements: String(movements),
      carts: String(carts),
      cartItems: String(cartItems),
      patches: String(patches),
      favorites: String(favorites),
      trackingEvents: String(trackingEvents),
    };
  }

  const tokenOf = (who: 'a' | 'b' | 'admin') =>
    `Bearer ${jwt.sign({ sub: users[who].id, email: users[who].email, tv: 0 })}`;

  const server = () => request(app.getHttpServer());

  const addToCart = (who: 'a' | 'b' | 'admin', body: object) =>
    server()
      .post('/cart/items')
      .set('Authorization', tokenOf(who))
      .send(body)
      .expect(201);

  const createOrder = (who: 'a' | 'b' | 'admin', body: object = {}) =>
    server()
      .post('/orders')
      .set('Authorization', tokenOf(who))
      .send({
        enderecoId: addresses[who],
        metodoPagamento: 'PIX',
        ...body,
      });

  const stockOf = async (key: string) =>
    (
      await prisma.stock.findUniqueOrThrow({
        where: { variantSizeId: pvs[key] },
      })
    ).quantidade;

  const setStock = (key: string, quantidade: number) =>
    prisma.stock.update({
      where: { variantSizeId: pvs[key] },
      data: { quantidade, reservado: 0 },
    });

  const cartCount = (who: 'a' | 'b' | 'admin') =>
    prisma.cartItem.count({ where: { cart: { usuarioId: users[who].id } } });

  const ordersOf = (who: 'a' | 'b' | 'admin') =>
    prisma.order.count({ where: { usuarioId: users[who].id } });

  const tempMovements = () =>
    prisma.stockMovement.findMany({
      where: { stock: { variantSize: { variantId: { in: variantIds } } } },
      orderBy: { id: 'asc' },
    });

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    baseline = await snapshotDb();

    const settings = await prisma.setting.findMany({
      where: {
        chave: { in: ['PERSONALIZACAO_PRECO', 'TAMANHO_ESPECIAL_PRECO'] },
      },
    });
    personalizacaoPreco = Number(
      settings.find((s) => s.chave === 'PERSONALIZACAO_PRECO')!.valor,
    );
    tamanhoEspecialPreco = Number(
      settings.find((s) => s.chave === 'TAMANHO_ESPECIAL_PRECO')!.valor,
    );

    // Referências existentes (somente leitura)
    const team = await prisma.team.findFirstOrThrow({ orderBy: { id: 'asc' } });
    const brand = await prisma.brand.findFirstOrThrow({
      orderBy: { id: 'asc' },
    });
    const category = await prisma.category.findFirstOrThrow({
      orderBy: { id: 'asc' },
    });
    const sizes = Object.fromEntries(
      (
        await prisma.size.findMany({
          where: { nome: { in: ['P', 'M', 'G', 'GG', '2G'] } },
        })
      ).map((size) => [size.nome, size.id]),
    );

    // Usuários temporários
    for (const [key, perfil] of [
      ['a', PerfilUsuario.CUSTOMER],
      ['b', PerfilUsuario.CUSTOMER],
      ['admin', PerfilUsuario.ADMIN],
    ] as const) {
      const email = `${TAG}-${key}@teste.local`;
      const user = await prisma.usuario.create({
        data: { nome: `E2E Pedido ${key}`, email, perfil },
      });

      users[key] = { id: user.id, email };

      addresses[key] = (
        await prisma.address.create({
          data: {
            usuarioId: user.id,
            destinatario: `Cliente ${key}`,
            cpf: '52998224725',
            telefone: '41999998888',
            cep: '80010000',
            cepFormatado: '80010-000',
            endereco: 'Rua XV de Novembro',
            numero: '100',
            complemento: 'Apto 12',
            bairro: 'Centro',
            cidade: 'Curitiba',
            estado: 'PR',
            principal: true,
          },
        })
      ).id;
    }

    const product = async (suffix: string, sku: string | null) => {
      const created = await prisma.product.create({
        data: {
          nome: `E2E Pedido ${suffix}`,
          slug: `${TAG}-${suffix}`,
          folder: `${TAG}-${suffix}`,
          sku,
          brandId: brand.id,
          categoryId: category.id,
          teamId: team.id,
        },
      });

      productIds.push(created.id);

      return created.id;
    };

    pPronta = await product('pronta', null);
    pEncomenda = await product('encomenda', `E2E-PROD-${STAMP}`);
    pSnap = await product('snap', null);
    pMisto = await product('misto', null);

    const variant = async (data: {
      productId: number;
      sku: string | null;
      disponibilidade: ProductAvailability;
      preco: number;
      prazoDias?: number;
      modelo: ProductVariantModel;
      manga: SleeveType;
    }) => {
      const created = await prisma.productVariant.create({
        data: { nome: 'E2E', ...data },
      });

      variantIds.push(created.id);

      return created.id;
    };

    vPronta = await variant({
      productId: pPronta,
      sku: `E2E-VAR-${STAMP}`,
      disponibilidade: ProductAvailability.PRONTA_ENTREGA,
      preco: 100,
      modelo: ProductVariantModel.TORCEDOR,
      manga: SleeveType.SHORT,
    });
    vEncomenda = await variant({
      productId: pEncomenda,
      sku: null,
      disponibilidade: ProductAvailability.SOB_ENCOMENDA,
      preco: 150,
      prazoDias: 30,
      modelo: ProductVariantModel.JOGADOR,
      manga: SleeveType.LONG,
    });
    vSnap = await variant({
      productId: pSnap,
      sku: null,
      disponibilidade: ProductAvailability.SOB_ENCOMENDA,
      preco: 80,
      modelo: ProductVariantModel.RETRO,
      manga: SleeveType.SHORT,
    });
    // Disponibilidade legada PRONTA_ENTREGA: o modo vem de cada tamanho
    vMisto = await variant({
      productId: pMisto,
      sku: null,
      disponibilidade: ProductAvailability.PRONTA_ENTREGA,
      preco: 120,
      prazoDias: 20,
      modelo: ProductVariantModel.TORCEDOR,
      manga: SleeveType.SHORT,
    });

    const size = async (
      key: string,
      variantId: number,
      sizeId: number,
      sku: string | null,
      quantidade: number,
      aceitaEncomenda = false,
    ) => {
      const created = await prisma.productVariantSize.create({
        data: {
          variantId,
          sizeId,
          sku,
          aceitaEncomenda,
          estoque: { create: { quantidade, reservado: 0 } },
        },
      });

      pvs[key] = created.id;
    };

    await size('M', vPronta, sizes.M, `E2E-M-${STAMP}`, 5);
    await size('G', vPronta, sizes.G, null, 1);
    await size('P', vPronta, sizes.P, `E2E-P-${STAMP}`, 1);
    await size('2G', vPronta, sizes['2G'], null, 10);
    await size('ENC', vEncomenda, sizes.M, null, 0, true);
    await size('SNAP', vSnap, sizes.M, null, 0, true);
    await size('MP', vMisto, sizes.P, null, 2, true);
    await size('MG', vMisto, sizes.G, null, 0, true);
    await size('MM', vMisto, sizes.M, null, 1, false);

    // Pronta entrega sem encomenda: baixa e devolução reais de estoque
    pConc = await product('concorrencia', null);
    vConc = await variant({
      productId: pConc,
      sku: null,
      disponibilidade: ProductAvailability.PRONTA_ENTREGA,
      preco: 90,
      modelo: ProductVariantModel.TORCEDOR,
      manga: SleeveType.SHORT,
    });
    await size('CA', vConc, sizes.P, null, 100);
    await size('CB', vConc, sizes.G, null, 100);
    await size('CC', vConc, sizes.GG, null, 100);
    await size('CANC', vConc, sizes.M, null, 50);

    patchId = (
      await prisma.productPatch.create({
        data: { variantId: vPronta, nome: 'E2E Libertadores', preco: 25 },
      })
    ).id;

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [
        OrderController,
        CartController,
        ShippingController,
        StockController,
        ProductVariantSizeController,
      ],
      providers: [
        { provide: PrismaService, useValue: prisma },
        JwtStrategy,
        UsersService,
        AuthTokenService,
        SettingsService,
        StoreSettingsService,
        PriceCalculationService,
        CartItemRulesValidator,
        FindCartService,
        AddCartItemService,
        UpdateCartItemService,
        RemoveCartItemService,
        ClearCartService,
        FindAddressService,
        OrderCodeService,
        CalculateShippingService,
        QuoteShippingService,
        {
          provide: ShippingSettingsService,
          useFactory: (settingsService: SettingsService) => {
            const real = new ShippingSettingsService(settingsService);

            return {
              get: () => {
                if (shipping.mode === 'real') return real.get();

                if (shipping.mode === 'missing') {
                  return Promise.reject(
                    new ServiceUnavailableException(
                      'Frete não configurado. Cadastre: FRETE_ORIGEM_CEP.',
                    ),
                  );
                }

                return Promise.resolve({ ...shipping.config });
              },
            };
          },
          inject: [SettingsService],
        },
        { provide: CEP_LOCATION_RESOLVER, useValue: cepResolver },
        { provide: ROUTE_DISTANCE_RESOLVER, useValue: routeResolver },
        // Sem limite: a suíte cria muitos pedidos com os mesmos usuários
        {
          provide: ShippingRateLimiter,
          useValue: {
            executar: (
              ...[, , consultar]: Parameters<ShippingRateLimiter['executar']>
            ) => consultar(),
          },
        },
        CreateOrderService,
        FindOrderService,
        RegisterTrackingEventService,
        CorrectTrackingEventService,
        UpdateOrderStatusService,
        UpdateCarrierTrackingService,
        FindStockService,
        StockMovementService,
        CreateProductVariantSizeService,
        UpdateProductVariantSizeService,
        DeleteProductVariantSizeService,
        FindProductVariantSizeService,
        // E-mail simulado: nada sai do ambiente de teste
        { provide: MailService, useValue: mail },
        // Pagamento, cancelamento seguro e expiração (sem agendador)
        { provide: InfinitePayClient, useValue: infinitePay },
        ConfirmPaymentService,
        CreateCheckoutService,
        OrderCancellationService,
        ExpireOrdersService,
        CancelOrderService,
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

    jwt = moduleRef.get(JwtService);
  }, 60000);

  /**
   * Manutenção dos testes: pedidos que ficaram abertos são arquivados
   * direto no banco (sem devolver estoque), para que o limite de 3 pedidos
   * abertos por cliente não interfira em testes que não tratam dele. Só os
   * criados a partir de `desde` (pedidos de beforeAll ficam como estão).
   */
  let inicioDoTeste = new Date();

  beforeEach(() => {
    inicioDoTeste = new Date();
  });

  const arquivarAbertos = (desde: Date = inicioDoTeste) =>
    prisma.order.updateMany({
      where: {
        usuarioId: { in: Object.values(users).map((u) => u.id) },
        status: { in: ['PENDING', 'WAITING_PAYMENT'] },
        createdAt: { gte: desde },
      },
      data: {
        status: 'CANCELED',
        motivoCancelamento: 'MANUAL',
        canceladoEm: new Date(),
      },
    });

  afterEach(async () => {
    jest.restoreAllMocks();
    await arquivarAbertos();

    shipping.mode = 'fake';
    shipping.config = { ...REGRA_COMERCIAL, freteGratisAcimaDe: 0 };
    shipping.destinoKm = 5;
    shipping.destinoCidade = 'Curitiba';
    shipping.providerError = null;
    shipping.rotaError = null;
    shipping.live = null;
    shipping.consultados = [];

    // Carrinhos dos usuários temporários sempre vazios entre os testes
    await prisma.cartItem.deleteMany({
      where: {
        cart: { usuarioId: { in: Object.values(users).map((u) => u.id) } },
      },
    });
  });

  afterAll(async () => {
    const userIds = Object.values(users).map((u) => u.id);

    // Ordem respeita as FKs: pedidos → usuários → patches → produtos
    await prisma.order.deleteMany({ where: { usuarioId: { in: userIds } } });
    await prisma.usuario.deleteMany({ where: { id: { in: userIds } } });
    await prisma.productPatch.deleteMany({
      where: { variantId: { in: variantIds } },
    });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });

    // Banco volta exatamente ao estado inicial
    expect(await snapshotDb()).toEqual(baseline);

    await app?.close();
    await prisma.$disconnect();
  }, 60000);

  /* -------------------------------------------------------------- */

  it('sem token → 401', async () => {
    await server()
      .post('/orders')
      .send({ enderecoId: 1, metodoPagamento: 'PIX' })
      .expect(401);
  });

  it('carrinho vazio → 400', async () => {
    const response = await createOrder('a').expect(400);

    expect(response.body).toMatchObject({
      message: 'Seu carrinho está vazio.',
    });
  });

  it('endereço inexistente ou de outro usuário → 404 (nada é criado)', async () => {
    await addToCart('a', {
      productId: pPronta,
      variantId: vPronta,
      productSizeId: pvs.M,
    });

    await createOrder('a', { enderecoId: 999999999 }).expect(404);
    await createOrder('a', { enderecoId: addresses.b }).expect(404);

    expect(await ordersOf('a')).toBe(0);
    expect(await cartCount('a')).toBe(1);
    expect(await stockOf('M')).toBe(5);
  });

  describe('pedido completo', () => {
    let order: OrderBody;
    let estoqueAntes: Record<string, number>;

    beforeAll(async () => {
      estoqueAntes = {
        M: await stockOf('M'),
        G: await stockOf('G'),
        '2G': await stockOf('2G'),
        ENC: await stockOf('ENC'),
      };

      // Pronta entrega: M ×2 com patch (personalização só em sob encomenda)
      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.M,
        quantidade: 2,
        patchId,
      });
      // Pronta entrega: G (SKU da oferta) e 2G (tamanho especial)
      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.G,
      });
      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs['2G'],
      });
      // Sob encomenda: SKU do produto, prazo 30, com personalização
      await addToCart('a', {
        productId: pEncomenda,
        variantId: vEncomenda,
        productSizeId: pvs.ENC,
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
      });
      // Sob encomenda: nenhum SKU → SNAP
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      order = (
        await createOrder('a', { observacao: 'Entregar à tarde' }).expect(201)
      ).body as OrderBody;
    });

    const itemOf = (key: string) =>
      order.itens.find((item) => item.productSizeId === pvs[key])!;

    it('Order: código, status, totais (frete/desconto 0) e observação', () => {
      const m = 100 + 25;
      const g2 = 100 + tamanhoEspecialPreco;
      const enc = 150 + personalizacaoPreco;
      const subtotal = Number((m * 2 + 100 + g2 + enc + 80).toFixed(2));

      expect(order.codigo).toMatch(/^PZM-\d{8}-[A-HJ-NP-Z2-9]{4}$/);
      expect(order).toMatchObject({
        status: 'PENDING',
        subtotal,
        desconto: 0,
        frete: 0,
        total: subtotal,
        precosAtualizados: false,
      });
    });

    it('snapshot do endereço em todas as colunas entrega*', async () => {
      expect(order.enderecoId).toBe(addresses.a);
      expect(order.entrega).toEqual({
        destinatario: 'Cliente a',
        cpf: '52998224725',
        telefone: '41999998888',
        cep: '80010-000',
        endereco: 'Rua XV de Novembro',
        numero: '100',
        complemento: 'Apto 12',
        bairro: 'Centro',
        cidade: 'Curitiba',
        estado: 'PR',
        pais: 'Brasil',
      });

      const db = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(db.entregaDestinatario).toBe('Cliente a');
      expect(db.observacao).toBe('Entregar à tarde');
    });

    it('OrderItem M (pronta entrega): patch + SKU do tamanho + snapshot, sem personalização', () => {
      expect(itemOf('M')).toMatchObject({
        nomeProduto: 'E2E Pedido pronta',
        variante: 'Torcedor · Manga curta',
        tamanho: 'M',
        sku: `E2E-M-${STAMP}`,
        imagem: null,
        quantidade: 2,
        precoUnitario: 100 + 25,
        subtotal: (100 + 25) * 2,
        patchId,
        nomePatch: 'E2E Libertadores',
        precoPatch: 25,
        personalizacao: false,
        patchNome: null,
        patchNumero: null,
        prazoDias: null,
      });
    });

    it('SKU: fallback para a oferta (G), produto (sob encomenda) e SNAP', () => {
      expect(itemOf('G')).toMatchObject({
        sku: `E2E-VAR-${STAMP}`,
        personalizacao: false,
        patchId: null,
        nomePatch: null,
        precoPatch: null,
      });
      expect(itemOf('ENC')).toMatchObject({
        sku: `E2E-PROD-${STAMP}`,
        prazoDias: 30,
        variante: 'Jogador · Manga comprida',
        // Personalização (sob encomenda) com nome/número no snapshot
        precoUnitario: 150 + personalizacaoPreco,
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
      });
      expect(itemOf('SNAP')).toMatchObject({
        sku: `SNAP-P${pSnap}-V${vSnap}-S${pvs.SNAP}`,
        variante: 'Retrô',
      });
    });

    it('preço do tamanho especial (2G) recalculado no servidor', () => {
      expect(itemOf('2G').precoUnitario).toBe(
        Number((100 + tamanhoEspecialPreco).toFixed(2)),
      );
    });

    it('estoque: baixa só em pronta entrega; sob encomenda intacto', async () => {
      expect(await stockOf('M')).toBe(estoqueAntes.M - 2);
      expect(await stockOf('G')).toBe(estoqueAntes.G - 1);
      expect(await stockOf('2G')).toBe(estoqueAntes['2G'] - 1);
      expect(await stockOf('ENC')).toBe(estoqueAntes.ENC);
    });

    it('StockMovement SALE com referencia = código, variação e antes/depois', async () => {
      const movements = (await tempMovements()).filter(
        (movement) => movement.referencia === order.codigo,
      );

      expect(movements).toHaveLength(3);
      expect(movements.every((m) => m.tipo === StockMovementType.SALE)).toBe(
        true,
      );

      const m = movements.find((movement) => movement.quantidade === -2)!;
      expect(m).toMatchObject({
        quantidadeAntes: estoqueAntes.M,
        quantidadeDepois: estoqueAntes.M - 2,
      });
    });

    it('OrderHistory inicial e Payment PENDING', async () => {
      expect(order.historico).toEqual([
        expect.objectContaining({
          status: 'PENDING',
          descricao: 'Pedido criado.',
        }),
      ]);
      expect(order.pagamento).toMatchObject({
        metodo: 'PIX',
        status: 'PENDING',
        valor: order.total,
      });

      const history = await prisma.orderHistory.findMany({
        where: { orderId: order.id },
      });
      expect(history).toEqual([
        expect.objectContaining({ usuario: users.a.email }),
      ]);
      expect(await prisma.payment.count({ where: { orderId: order.id } })).toBe(
        1,
      );
      expect(
        await prisma.orderItem.count({ where: { orderId: order.id } }),
      ).toBe(5);
    });

    it('carrinho limpo após o sucesso', async () => {
      expect(await cartCount('a')).toBe(0);
    });

    it('alterar ou excluir o endereço depois não muda o pedido', async () => {
      await prisma.address.update({
        where: { id: addresses.a },
        data: { endereco: 'Outra rua', numero: '999' },
      });

      let db = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(db).toMatchObject({
        entregaEndereco: 'Rua XV de Novembro',
        entregaNumero: '100',
      });

      // Exclusão: enderecoId vira null (SET NULL), snapshot permanece
      await prisma.address.delete({ where: { id: addresses.a } });
      db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db).toMatchObject({
        enderecoId: null,
        entregaEndereco: 'Rua XV de Novembro',
      });

      addresses.a = (
        await prisma.address.create({
          data: {
            usuarioId: users.a.id,
            destinatario: 'Cliente a',
            cep: '80010000',
            cepFormatado: '80010-000',
            endereco: 'Rua Nova',
            numero: '1',
            bairro: 'Centro',
            cidade: 'Curitiba',
            estado: 'PR',
            principal: true,
          },
        })
      ).id;
    });

    it('excluir o patch depois não muda o pedido (patchId → null, nome/preço preservados)', async () => {
      await prisma.productPatch.delete({ where: { id: patchId } });

      const item = await prisma.orderItem.findFirstOrThrow({
        where: { orderId: order.id, productSizeId: pvs.M },
      });

      expect(item).toMatchObject({
        patchId: null,
        nomePatch: 'E2E Libertadores',
      });
      expect(Number(item.precoPatch)).toBe(25);

      patchId = (
        await prisma.productPatch.create({
          data: { variantId: vPronta, nome: 'E2E Libertadores', preco: 25 },
        })
      ).id;
    });
  });

  it('preço alterado depois de ir para o carrinho → pedido usa o preço atual', async () => {
    await addToCart('a', {
      productId: pEncomenda,
      variantId: vEncomenda,
      productSizeId: pvs.ENC,
    });

    await prisma.productVariant.update({
      where: { id: vEncomenda },
      data: { preco: 175 },
    });

    try {
      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(order.itens[0].precoUnitario).toBe(175);
      expect(order.total).toBe(175);
      expect(order.precosAtualizados).toBe(true);
    } finally {
      await prisma.productVariant.update({
        where: { id: vEncomenda },
        data: { preco: 150 },
      });
    }
  });

  it('item desatualizado (oferta desativada) → 409 com o nome do produto; nada muda', async () => {
    await addToCart('a', {
      productId: pEncomenda,
      variantId: vEncomenda,
      productSizeId: pvs.ENC,
    });
    await prisma.productVariant.update({
      where: { id: vEncomenda },
      data: { ativo: false },
    });

    try {
      const ordersAntes = await ordersOf('a');
      const response = await createOrder('a').expect(409);

      expect(response.body).toMatchObject({
        message: 'E2E Pedido encomenda: Esta oferta não está disponível.',
      });
      expect(await ordersOf('a')).toBe(ordersAntes);
      expect(await cartCount('a')).toBe(1);
    } finally {
      await prisma.productVariant.update({
        where: { id: vEncomenda },
        data: { ativo: true },
      });
    }
  });

  it('quantidade acima do estoque → 409; estoque, pedido e carrinho intactos', async () => {
    await setStock('P', 1);
    await addToCart('a', {
      productId: pPronta,
      variantId: vPronta,
      productSizeId: pvs.P,
    });
    await setStock('P', 0); // alguém comprou depois

    const ordersAntes = await ordersOf('a');

    await createOrder('a').expect(409);

    expect(await stockOf('P')).toBe(0);
    expect(await ordersOf('a')).toBe(ordersAntes);
    expect(await cartCount('a')).toBe(1);
  });

  it('rollback completo se a última etapa falhar (limpeza do carrinho)', async () => {
    await setStock('M', 5);
    await addToCart('a', {
      productId: pPronta,
      variantId: vPronta,
      productSizeId: pvs.M,
      quantidade: 2,
    });

    const antes = {
      orders: await prisma.order.count(),
      items: await prisma.orderItem.count(),
      payments: await prisma.payment.count(),
      history: await prisma.orderHistory.count(),
      movements: await prisma.stockMovement.count(),
      tracking: await prisma.orderTrackingEvent.count(),
    };

    jest
      .spyOn(
        CreateOrderService.prototype as unknown as {
          clearOrderedItems: () => Promise<void>;
        },
        'clearOrderedItems',
      )
      .mockRejectedValueOnce(new Error('falha simulada no fim da transação'));

    await createOrder('a').expect(500);

    expect(await stockOf('M')).toBe(5); // baixa desfeita
    // COMPRA_CONFIRMADA também é desfeita (mesma transação)
    expect({
      orders: await prisma.order.count(),
      items: await prisma.orderItem.count(),
      payments: await prisma.payment.count(),
      history: await prisma.orderHistory.count(),
      movements: await prisma.stockMovement.count(),
      tracking: await prisma.orderTrackingEvent.count(),
    }).toEqual(antes);
    expect(await cartCount('a')).toBe(1);
  });

  it('rollback de baixa parcial: 1º tamanho baixado, 2º sem estoque → tudo desfeito', async () => {
    await setStock('M', 5);
    await setStock('G', 1);
    await addToCart('a', {
      productId: pPronta,
      variantId: vPronta,
      productSizeId: pvs.M,
    });
    await addToCart('a', {
      productId: pPronta,
      variantId: vPronta,
      productSizeId: pvs.G,
    });
    await setStock('G', 0);

    // Pula a pré-checagem/conversão para exercitar a própria baixa atômica
    jest
      .spyOn(
        CreateOrderService.prototype as unknown as {
          applyStockConversions: (tx: unknown, lines: unknown[]) => unknown;
        },
        'applyStockConversions',
      )
      .mockImplementation((_tx, lines) => Promise.resolve(lines));

    const movementsAntes = await prisma.stockMovement.count();
    const response = await createOrder('a').expect(409);

    expect(response.body).toMatchObject({
      message: 'E2E Pedido pronta: estoque insuficiente para o tamanho G.',
    });
    expect(await stockOf('M')).toBe(5);
    expect(await stockOf('G')).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(movementsAntes);
    expect(await cartCount('a')).toBe(2);
  });

  it('concorrência: 3 pedidos simultâneos pela última unidade → só 1 sucesso, estoque nunca negativo', async () => {
    await setStock('P', 1);

    for (const who of ['a', 'b', 'admin'] as const) {
      await addToCart(who, {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.P,
      });
    }

    const movementsAntes = (await tempMovements()).length;

    const responses = await Promise.all(
      (['a', 'b', 'admin'] as const).map((who) => createOrder(who)),
    );

    const status = responses.map((response) => response.status).sort();

    expect(status).toEqual([201, 409, 409]);
    expect(await stockOf('P')).toBe(0);

    const novos = (await tempMovements()).slice(movementsAntes);
    expect(novos).toHaveLength(1);
    expect(novos[0]).toMatchObject({
      quantidade: -1,
      quantidadeAntes: 1,
      quantidadeDepois: 0,
    });

    // Perdedores mantêm o carrinho; o vencedor ficou com o carrinho vazio
    const carrinhos = await Promise.all(
      (['a', 'b', 'admin'] as const).map((who) => cartCount(who)),
    );
    expect([...carrinhos].sort()).toEqual([0, 1, 1]);
  });

  it('ADMIN também pode criar pedido para si', async () => {
    await addToCart('admin', {
      productId: pSnap,
      variantId: vSnap,
      productSizeId: pvs.SNAP,
    });

    const order = (await createOrder('admin').expect(201)).body as OrderBody;

    expect(order.status).toBe('PENDING');
  });

  it('código: colisão na geração tenta outro código', async () => {
    const existing = await prisma.order.findFirstOrThrow({
      where: { usuarioId: users.a.id },
    });

    await addToCart('a', {
      productId: pSnap,
      variantId: vSnap,
      productSizeId: pvs.SNAP,
    });

    jest
      .spyOn(OrderCodeService.prototype, 'generate')
      .mockReturnValueOnce(existing.codigo)
      .mockReturnValueOnce('PZM-20261002-ZZ99');

    const order = (await createOrder('a').expect(201)).body as OrderBody;

    expect(order.codigo).toBe('PZM-20261002-ZZ99');
  });

  it('código: colisão no insert (corrida) refaz a transação inteira uma vez', async () => {
    const existing = await prisma.order.findFirstOrThrow({
      where: { usuarioId: users.a.id },
    });

    await setStock('2G', 10);
    await addToCart('a', {
      productId: pPronta,
      variantId: vPronta,
      productSizeId: pvs['2G'],
    });

    const movementsAntes = (await tempMovements()).length;

    // 1ª tentativa recebe um código já usado (sem passar pela checagem)
    const spy = jest
      .spyOn(OrderCodeService.prototype, 'nextAvailable')
      .mockResolvedValueOnce(existing.codigo);

    const order = (await createOrder('a').expect(201)).body as OrderBody;

    expect(spy).toHaveBeenCalledTimes(2);
    expect(order.codigo).not.toBe(existing.codigo);
    // A 1ª tentativa foi desfeita: estoque baixado e movimentado uma única vez
    expect(await stockOf('2G')).toBe(9);
    const novos = (await tempMovements()).slice(movementsAntes);
    expect(novos).toEqual([
      expect.objectContaining({
        referencia: order.codigo,
        quantidade: -1,
        quantidadeAntes: 10,
        quantidadeDepois: 9,
      }),
    ]);
  });

  it('códigos de pedido são únicos', async () => {
    const codes = await prisma.order.findMany({
      where: { usuarioId: { in: Object.values(users).map((u) => u.id) } },
      select: { codigo: true },
    });

    expect(new Set(codes.map((c) => c.codigo)).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThanOrEqual(5);
  });

  /* -------------------------- GET /orders --------------------------- */

  describe('acompanhamento Piazada (código, timeline e admin)', () => {
    type Tracking = {
      codigo: string | null;
      atual: {
        evento: string;
        rotulo: string;
        frase: string;
        observacao: string | null;
      } | null;
      etapas: { evento: string; estado: string; observacao: string | null }[];
    };
    type TrackedOrder = OrderBody & { acompanhamento: Tracking };

    const register = (
      id: number,
      body: object,
      who: 'a' | 'b' | 'admin' = 'admin',
    ) =>
      server()
        .post(`/orders/${id}/acompanhamento/eventos`)
        .set('Authorization', tokenOf(who))
        .send(body);

    const correct = (id: number, body: object) =>
      server()
        .patch(`/orders/${id}/acompanhamento/eventos/ultimo`)
        .set('Authorization', tokenOf('admin'))
        .send(body);

    const newOrder = async (who: 'a' | 'b' = 'a') => {
      await addToCart(who, {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      return (await createOrder(who).expect(201)).body as TrackedOrder;
    };

    const eventsOf = (orderId: number) =>
      prisma.orderTrackingEvent.findMany({
        where: { orderId },
        orderBy: { id: 'asc' },
      });

    const stateOf = (tracking: Tracking) =>
      tracking.etapas.map((etapa) => [etapa.evento, etapa.estado]);

    beforeEach(() => {
      mail.sendOrderTrackingEmail.mockReset();
      mail.sendOrderTrackingEmail.mockResolvedValue(undefined);
    });

    it('criação: código PIAZADA# próprio + COMPRA_CONFIRMADA automática (sem e-mail)', async () => {
      const order = await newOrder();

      expect(order.acompanhamento.codigo).toMatch(
        /^PIAZADA#[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/,
      );
      expect(order.acompanhamento.codigo).not.toBe(order.codigo);
      expect(order.acompanhamento.atual).toMatchObject({
        evento: 'COMPRA_CONFIRMADA',
        rotulo: 'Compra confirmada',
      });
      expect(order.acompanhamento.etapas).toHaveLength(9);

      const db = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(db.codigoAcompanhamento).toBe(order.acompanhamento.codigo);
      expect(db.codigoRastreio).toBeNull(); // rastreio externo intacto

      const events = await eventsOf(order.id);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        evento: 'COMPRA_CONFIRMADA',
        registradoPor: null,
      });
      expect(mail.sendOrderTrackingEmail).not.toHaveBeenCalled();
    });

    it('códigos únicos: colisão com um código existente gera outro', async () => {
      const first = await newOrder();

      jest
        .spyOn(OrderCodeService.prototype, 'generateTracking')
        .mockReturnValueOnce(first.acompanhamento.codigo!)
        .mockReturnValueOnce('PIAZADA#ZZZZ99');

      const second = await newOrder();

      expect(second.acompanhamento.codigo).toBe('PIAZADA#ZZZZ99');
    });

    it('índice único no banco recusa código repetido', async () => {
      const first = await newOrder();
      const second = await newOrder();

      await expect(
        prisma.order.update({
          where: { id: second.id },
          data: { codigoAcompanhamento: first.acompanhamento.codigo },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('sequência sob encomenda: avança, observação salva, e-mail após o registro', async () => {
      const order = await newOrder();

      await register(order.id, { evento: 'VALIDACAO_FORNECEDOR' }).expect(201);
      await register(order.id, {
        evento: 'VALIDACAO_FORNECEDOR_CONFIRMADA',
      }).expect(201);
      const response = await register(order.id, {
        evento: 'EM_PRODUCAO',
        observacao: 'A camisa entrou em produção junto ao fornecedor.',
      }).expect(201);

      const tracking = (response.body as TrackedOrder).acompanhamento;
      expect(tracking.atual).toMatchObject({
        evento: 'EM_PRODUCAO',
        frase: 'Seu pedido está em produção',
        observacao: 'A camisa entrou em produção junto ao fornecedor.',
      });
      expect(stateOf(tracking).slice(0, 5)).toEqual([
        ['COMPRA_CONFIRMADA', 'concluida'],
        ['VALIDACAO_FORNECEDOR', 'concluida'],
        ['VALIDACAO_FORNECEDOR_CONFIRMADA', 'concluida'],
        ['EM_PRODUCAO', 'atual'],
        ['DESPACHADO', 'futura'],
      ]);

      const events = await eventsOf(order.id);
      expect(events.map((e) => e.evento)).toEqual([
        'COMPRA_CONFIRMADA',
        'VALIDACAO_FORNECEDOR',
        'VALIDACAO_FORNECEDOR_CONFIRMADA',
        'EM_PRODUCAO',
      ]);
      expect(events[3].registradoPor).toBe(users.admin.email);

      // Um e-mail por nova etapa, com os dados do pedido
      expect(mail.sendOrderTrackingEmail).toHaveBeenCalledTimes(3);
      expect(mail.sendOrderTrackingEmail).toHaveBeenLastCalledWith({
        email: users.a.email,
        nome: expect.any(String) as string,
        orderId: order.id,
        codigoPedido: order.codigo,
        codigoAcompanhamento: order.acompanhamento.codigo,
        rotulo: 'Em produção',
        frase: 'Seu pedido está em produção',
        observacao: 'A camisa entrou em produção junto ao fornecedor.',
      });

      // Cliente vê a atualização e não vê quem registrou
      const visto = await server()
        .get(`/orders/${order.id}`)
        .set('Authorization', tokenOf('a'))
        .expect(200);
      expect((visto.body as TrackedOrder).acompanhamento.atual?.evento).toBe(
        'EM_PRODUCAO',
      );
      expect(JSON.stringify(visto.body)).not.toContain(users.admin.email);

      // Lista: código e etapa atual
      const lista = await server()
        .get('/orders')
        .set('Authorization', tokenOf('a'))
        .expect(200);
      expect(
        (
          lista.body as {
            items: {
              id: number;
              codigoAcompanhamento: string;
              acompanhamentoAtual: { rotulo: string };
            }[];
          }
        ).items.find((item) => item.id === order.id),
      ).toMatchObject({
        codigoAcompanhamento: order.acompanhamento.codigo,
        acompanhamentoAtual: { evento: 'EM_PRODUCAO', rotulo: 'Em produção' },
      });
    });

    it('pronta entrega: etapas puladas são permitidas e ocultas', async () => {
      const order = await newOrder();

      await register(order.id, { evento: 'DESPACHADO' }).expect(201);
      const response = await register(order.id, {
        evento: 'EM_CURITIBA',
      }).expect(201);

      expect(stateOf((response.body as TrackedOrder).acompanhamento)).toEqual([
        ['COMPRA_CONFIRMADA', 'concluida'],
        ['DESPACHADO', 'concluida'],
        ['EM_CURITIBA', 'atual'],
        ['SAIU_PARA_ENTREGA', 'futura'],
        ['ENTREGUE', 'futura'],
      ]);
    });

    it.each([
      ['repetir a etapa atual', 'DESPACHADO'],
      ['voltar para uma etapa anterior', 'EM_PRODUCAO'],
      ['repetir a compra confirmada', 'COMPRA_CONFIRMADA'],
    ])('%s → 409; nada é gravado nem enviado', async (_caso, evento) => {
      const order = await newOrder();
      await register(order.id, { evento: 'DESPACHADO' }).expect(201);
      mail.sendOrderTrackingEmail.mockClear();

      const response = await register(order.id, { evento }).expect(409);

      expect((response.body as { message: string }).message).toMatch(
        /A timeline só avança/,
      );
      expect(await eventsOf(order.id)).toHaveLength(2);
      expect(mail.sendOrderTrackingEmail).not.toHaveBeenCalled();
    });

    it('depois de ENTREGUE nenhum evento novo', async () => {
      const order = await newOrder();
      await register(order.id, { evento: 'ENTREGUE' }).expect(201);

      const response = await register(order.id, {
        evento: 'SAIU_PARA_ENTREGA',
      }).expect(409);

      expect((response.body as { message: string }).message).toMatch(
        /já entregue/,
      );
    });

    it.each([['CANCELED'], ['REFUNDED']])(
      'pedido %s não recebe novos eventos (status não muda)',
      async (status) => {
        const order = await newOrder();
        await prisma.order.update({
          where: { id: order.id },
          data: { status: status as 'CANCELED' | 'REFUNDED' },
        });

        await register(order.id, { evento: 'DESPACHADO' }).expect(409);

        expect(await eventsOf(order.id)).toHaveLength(1);
        expect(
          (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
            .status,
        ).toBe(status);
      },
    );

    it('falha no envio do e-mail não desfaz o evento (201)', async () => {
      const order = await newOrder();
      mail.sendOrderTrackingEmail.mockRejectedValue(
        new Error('SMTP fora do ar'),
      );

      await register(order.id, {
        evento: 'DESPACHADO',
        observacao: 'Despachado hoje.',
      }).expect(201);

      const events = await eventsOf(order.id);
      expect(events.map((e) => e.evento)).toEqual([
        'COMPRA_CONFIRMADA',
        'DESPACHADO',
      ]);
      expect(mail.sendOrderTrackingEmail).toHaveBeenCalledTimes(1);
    });

    it('cliente não registra eventos (403) nem vê pedido de outro usuário (404)', async () => {
      const order = await newOrder('a');

      await register(order.id, { evento: 'DESPACHADO' }, 'a').expect(403);
      await server()
        .get(`/orders/${order.id}`)
        .set('Authorization', tokenOf('b'))
        .expect(404);
      expect(await eventsOf(order.id)).toHaveLength(1);
    });

    it('pedido inexistente → 404', async () => {
      await register(999999999, { evento: 'DESPACHADO' }).expect(404);
      await correct(999999999, { observacao: 'x' }).expect(404);
    });

    it('correção: só a observação do ÚLTIMO evento; anteriores intactos; sem e-mail', async () => {
      const order = await newOrder();
      await register(order.id, {
        evento: 'VALIDACAO_FORNECEDOR',
        observacao: 'Primeira observação.',
      }).expect(201);
      await register(order.id, {
        evento: 'EM_PRODUCAO',
        observacao: 'Texto com erro.',
      }).expect(201);
      mail.sendOrderTrackingEmail.mockClear();

      const response = await correct(order.id, {
        observacao: 'Texto corrigido.',
      }).expect(200);

      expect(
        (response.body as TrackedOrder).acompanhamento.atual,
      ).toMatchObject({
        evento: 'EM_PRODUCAO',
        observacao: 'Texto corrigido.',
      });
      const events = await eventsOf(order.id);
      expect(events.map((e) => [e.evento, e.observacao])).toEqual([
        ['COMPRA_CONFIRMADA', null],
        ['VALIDACAO_FORNECEDOR', 'Primeira observação.'],
        ['EM_PRODUCAO', 'Texto corrigido.'],
      ]);
      expect(mail.sendOrderTrackingEmail).not.toHaveBeenCalled();

      // null remove a observação do último
      await correct(order.id, { observacao: null }).expect(200);
      expect((await eventsOf(order.id))[2].observacao).toBeNull();
    });

    it('registros simultâneos da mesma etapa: só um é gravado', async () => {
      const order = await newOrder();

      const responses = await Promise.all([
        register(order.id, { evento: 'DESPACHADO' }),
        register(order.id, { evento: 'DESPACHADO' }),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(
        (await eventsOf(order.id)).filter((e) => e.evento === 'DESPACHADO'),
      ).toHaveLength(1);
    });
  });

  describe('admin de pedidos: status interno e rastreio da transportadora', () => {
    type AdminOrder = OrderBody & {
      status: string;
      acoes: {
        statusPermitidos: string[];
        podeRegistrarEtapa: boolean;
        podeCorrigirUltima: boolean;
      };
      codigoRastreio: string | null;
      transportadora: string | null;
      previsaoEntrega: string | null;
    };

    // SNAP: sob encomenda (sem baixa). CANC: pronta entrega (baixa real)
    const newOrder = async (key: 'SNAP' | 'CANC' = 'SNAP') => {
      await addToCart(
        'a',
        key === 'SNAP'
          ? { productId: pSnap, variantId: vSnap, productSizeId: pvs.SNAP }
          : { productId: pConc, variantId: vConc, productSizeId: pvs.CANC },
      );

      return (await createOrder('a').expect(201)).body as OrderBody;
    };

    const setStatus = (
      id: number,
      body: object,
      who: 'a' | 'b' | 'admin' = 'admin',
    ) =>
      server()
        .patch(`/orders/${id}/status`)
        .set('Authorization', tokenOf(who))
        .send(body);

    const setCarrier = (
      id: number,
      body: object,
      who: 'a' | 'b' | 'admin' = 'admin',
    ) =>
      server()
        .patch(`/orders/${id}/rastreio`)
        .set('Authorization', tokenOf(who))
        .send(body);

    const dbOrder = (id: number) =>
      prisma.order.findUniqueOrThrow({
        where: { id },
        include: { pagamento: true, historico: { orderBy: { id: 'asc' } } },
      });

    // "Pago" não é definido pelo ADMIN: simula a confirmação do pagamento
    // (gateway, integração futura) direto no banco
    const markPaid = (id: number) =>
      prisma.order.update({
        where: { id },
        data: {
          status: 'PAID',
          pagamento: { update: { status: 'PAID', pagoEm: new Date() } },
        },
      });

    beforeEach(() => {
      mail.sendOrderTrackingEmail.mockReset();
      mail.sendOrderTrackingEmail.mockResolvedValue(undefined);
    });

    it('fluxo completo PENDING → WAITING_PAYMENT → (pago) → PROCESSING → SHIPPED → DELIVERED', async () => {
      const order = await newOrder();
      const eventosAntes = await prisma.orderTrackingEvent.count({
        where: { orderId: order.id },
      });

      await setStatus(order.id, { status: 'WAITING_PAYMENT' }).expect(200);
      await markPaid(order.id);

      for (const status of ['PROCESSING', 'SHIPPED', 'DELIVERED']) {
        const response = await setStatus(order.id, { status }).expect(200);
        expect((response.body as AdminOrder).status).toBe(status);
      }

      const db = await dbOrder(order.id);
      expect(db.status).toBe('DELIVERED');
      expect(db.historico.map((h) => [h.status, h.usuario])).toEqual([
        ['PENDING', users.a.email],
        ['WAITING_PAYMENT', users.admin.email],
        ['PROCESSING', users.admin.email],
        ['SHIPPED', users.admin.email],
        ['DELIVERED', users.admin.email],
      ]);
      // Status não mexe na timeline Piazada nem envia e-mail
      expect(
        await prisma.orderTrackingEvent.count({ where: { orderId: order.id } }),
      ).toBe(eventosAntes);
      expect(mail.sendOrderTrackingEmail).not.toHaveBeenCalled();
    });

    it.each(['PENDING', 'WAITING_PAYMENT'])(
      'ADMIN não marca "Pago" manualmente (%s → PAID = 409; nada muda)',
      async (inicial) => {
        const order = await newOrder();
        if (inicial !== 'PENDING') {
          await setStatus(order.id, { status: inicial }).expect(200);
        }
        const antes = await dbOrder(order.id);

        const response = await setStatus(order.id, {
          status: 'PAID',
          observacao: 'Pix conferido no extrato.',
        }).expect(409);

        expect((response.body as { message: string }).message).toBe(
          'O status "Pago" é definido somente pela confirmação do pagamento.',
        );
        const db = await dbOrder(order.id);
        expect(db.status).toBe(inicial);
        expect(db.pagamento?.status).toBe('PENDING');
        expect(db.pagamento?.pagoEm).toBeNull();
        expect(db.historico).toHaveLength(antes.historico.length);
      },
    );

    it('cancelamento antes do pagamento: devolve o estoque da venda uma vez, com histórico e movimentação', async () => {
      const order = await newOrder('CANC');
      const estoqueAntes = await stockOf('CANC');

      const response = await setStatus(order.id, {
        status: 'CANCELED',
        observacao: 'Cliente desistiu.',
      }).expect(200);

      expect((response.body as AdminOrder).acoes.statusPermitidos).toEqual([]);
      expect(await stockOf('CANC')).toBe(estoqueAntes + 1);

      const db = await dbOrder(order.id);
      expect(db.status).toBe('CANCELED');
      expect(db.pagamento?.status).toBe('PENDING');
      expect(db.historico.at(-1)).toMatchObject({
        status: 'CANCELED',
        usuario: users.admin.email,
        descricao:
          'Status alterado de "Pendente" para "Cancelado". Cliente desistiu.',
      });

      const devolucoes = await prisma.stockMovement.findMany({
        where: {
          referencia: order.codigo,
          tipo: StockMovementType.CANCELED_ORDER,
        },
      });
      expect(devolucoes).toHaveLength(1);
      expect(devolucoes[0]).toMatchObject({
        quantidade: 1,
        registradoPor: users.admin.email,
      });

      // Segunda tentativa: 409 e nenhuma devolução a mais
      await setStatus(order.id, {
        status: 'CANCELED',
        observacao: 'De novo.',
      }).expect(409);
      expect(await stockOf('CANC')).toBe(estoqueAntes + 1);
    });

    it('cancelamento sem motivo → 400; nada muda', async () => {
      const order = await newOrder();

      await setStatus(order.id, { status: 'CANCELED' }).expect(400);
      expect((await dbOrder(order.id)).status).toBe('PENDING');
    });

    it('falha no meio da transação desfaz status, estoque e histórico', async () => {
      const order = await newOrder('CANC');
      const historicoAntes = (await dbOrder(order.id)).historico.length;
      const estoqueAntes = await stockOf('CANC');

      // Histórico do cancelamento: último passo do serviço compartilhado
      jest
        .spyOn(
          OrderCancellationService.prototype as unknown as {
            recordHistory: () => Promise<void>;
          },
          'recordHistory',
        )
        .mockRejectedValueOnce(new Error('falha simulada no histórico'));

      await setStatus(order.id, {
        status: 'CANCELED',
        observacao: 'Teste de falha.',
      }).expect(500);

      const db = await dbOrder(order.id);
      expect(db.status).toBe('PENDING');
      expect(db.pagamento?.status).toBe('PENDING');
      expect(db.historico).toHaveLength(historicoAntes);
      expect(await stockOf('CANC')).toBe(estoqueAntes);
      expect(
        await prisma.stockMovement.count({
          where: {
            referencia: order.codigo,
            tipo: StockMovementType.CANCELED_ORDER,
          },
        }),
      ).toBe(0);
    });

    it.each([
      ['salto', 'PENDING', 'PROCESSING'],
      ['mesmo status', 'PENDING', 'PENDING'],
      ['cancelamento depois de pago (fora desta fase)', 'PAID', 'CANCELED'],
      ['reembolso (fora desta fase)', 'PAID', 'REFUNDED'],
      ['retrocesso', 'PAID', 'PENDING'],
      ['retrocesso para aguardando pagamento', 'PAID', 'WAITING_PAYMENT'],
    ])('%s (%s → %s) → 409; nada muda', async (_caso, inicial, alvo) => {
      const order = await newOrder();
      if (inicial === 'PAID') await markPaid(order.id);
      const antes = await dbOrder(order.id);

      const response = await setStatus(order.id, {
        status: alvo,
        observacao: 'Motivo de teste.',
      }).expect(409);

      expect((response.body as { message: string }).message).toMatch(
        /Não é possível alterar o status/,
      );
      const depois = await dbOrder(order.id);
      expect(depois.status).toBe(inicial);
      expect(depois.historico).toHaveLength(antes.historico.length);
      expect(depois.pagamento?.status).toBe(antes.pagamento?.status);
    });

    it('DELIVERED não tem próximos status', async () => {
      const order = await newOrder();
      await markPaid(order.id);
      for (const status of ['PROCESSING', 'SHIPPED', 'DELIVERED']) {
        await setStatus(order.id, { status }).expect(200);
      }

      const response = await setStatus(order.id, { status: 'SHIPPED' }).expect(
        409,
      );
      expect((response.body as { message: string }).message).toMatch(
        /não tem próximos status/,
      );
    });

    it('cancelamentos simultâneos: só um é aplicado e o estoque volta uma vez', async () => {
      const order = await newOrder('CANC');
      const estoqueAntes = await stockOf('CANC');
      const body = { status: 'CANCELED', observacao: 'Simultâneo.' };

      const responses = await Promise.all([
        setStatus(order.id, body),
        setStatus(order.id, body),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(
        (await dbOrder(order.id)).historico.filter(
          (h) => h.status === 'CANCELED',
        ),
      ).toHaveLength(1);
      expect(await stockOf('CANC')).toBe(estoqueAntes + 1);
      expect(
        await prisma.stockMovement.count({
          where: {
            referencia: order.codigo,
            tipo: StockMovementType.CANCELED_ORDER,
          },
        }),
      ).toBe(1);
    });

    it('CUSTOMER não altera status nem rastreio (403); pedido inexistente → 404', async () => {
      const order = await newOrder();

      await setStatus(order.id, { status: 'WAITING_PAYMENT' }, 'a').expect(403);
      await setCarrier(order.id, { transportadora: 'X' }, 'a').expect(403);
      await setStatus(999999999, { status: 'WAITING_PAYMENT' }).expect(404);
      await setCarrier(999999999, { transportadora: 'X' }).expect(404);
      expect((await dbOrder(order.id)).status).toBe('PENDING');
    });

    it('rastreio: grava, altera parcialmente e limpa; não muda status, timeline nem envia e-mail', async () => {
      const order = await newOrder();
      const eventosAntes = await prisma.orderTrackingEvent.count({
        where: { orderId: order.id },
      });

      const response = await setCarrier(order.id, {
        transportadora: 'Correios',
        codigoRastreio: 'AA123456789BR',
        previsaoEntrega: '2026-10-15',
      }).expect(200);

      expect(response.body as AdminOrder).toMatchObject({
        transportadora: 'Correios',
        codigoRastreio: 'AA123456789BR',
        status: 'PENDING',
      });
      let db = await dbOrder(order.id);
      // Meio-dia UTC: o dia não muda no fuso de Brasília
      expect(db.previsaoEntrega?.toISOString()).toBe(
        '2026-10-15T12:00:00.000Z',
      );

      await setCarrier(order.id, { codigoRastreio: 'BB987654321BR' }).expect(
        200,
      );
      db = await dbOrder(order.id);
      expect(db).toMatchObject({
        transportadora: 'Correios',
        codigoRastreio: 'BB987654321BR',
      });

      await setCarrier(order.id, {
        transportadora: null,
        codigoRastreio: '',
        previsaoEntrega: null,
      }).expect(200);
      db = await dbOrder(order.id);
      expect(db).toMatchObject({
        transportadora: null,
        codigoRastreio: null,
        previsaoEntrega: null,
        status: 'PENDING',
      });
      expect(
        await prisma.orderTrackingEvent.count({ where: { orderId: order.id } }),
      ).toBe(eventosAntes);
      expect(mail.sendOrderTrackingEmail).not.toHaveBeenCalled();
    });

    it('rastreio: corpo vazio ou data inexistente → 400', async () => {
      const order = await newOrder();

      await setCarrier(order.id, {}).expect(400);
      await setCarrier(order.id, { previsaoEntrega: '2026-02-30' }).expect(400);
      expect((await dbOrder(order.id)).previsaoEntrega).toBeNull();
    });

    it('acoes só para o ADMIN; lista indica temRastreio', async () => {
      const order = await newOrder();
      await setCarrier(order.id, { transportadora: 'Correios' }).expect(200);

      const admin = (
        await server()
          .get(`/orders/${order.id}`)
          .set('Authorization', tokenOf('admin'))
          .expect(200)
      ).body as AdminOrder;
      expect(admin.acoes).toEqual({
        statusPermitidos: ['WAITING_PAYMENT', 'CANCELED'],
        podeRegistrarEtapa: true,
        podeCorrigirUltima: true,
      });

      const cliente = (
        await server()
          .get(`/orders/${order.id}`)
          .set('Authorization', tokenOf('a'))
          .expect(200)
      ).body as object;
      expect(cliente).not.toHaveProperty('acoes');
      expect(JSON.stringify(cliente)).not.toContain('registradoPor');

      const lista = (
        await server()
          .get('/orders')
          .set('Authorization', tokenOf('admin'))
          .expect(200)
      ).body as { items: { id: number; temRastreio: boolean }[] };
      expect(lista.items.find((item) => item.id === order.id)).toMatchObject({
        temRastreio: true,
      });
    });
  });

  describe('admin de estoque (GET/POST /stock e caminho do produto)', () => {
    type StockItem = {
      variantSizeId: number;
      produto: { id: number; nome: string };
      variante: {
        id: number;
        prazoDias: number | null;
        modelo: string;
        manga: string;
      };
      tamanho: { nome: string };
      sku: string | null;
      quantidade: number;
      reservado: number;
      disponivel: number;
      aceitaEncomenda: boolean;
      modo: string;
    };
    type MovementBody = {
      estoque: { quantidade: number; reservado: number; disponivel: number };
      movimentacao: {
        tipo: string;
        quantidade: number;
        quantidadeAntes: number;
        quantidadeDepois: number;
        observacao: string | null;
        registradoPor: string | null;
      } | null;
    };

    const listar = (query = '', who: 'a' | 'admin' = 'admin') =>
      server().get(`/stock${query}`).set('Authorization', tokenOf(who));

    const mover = (key: string, body: object, who: 'a' | 'admin' = 'admin') =>
      server()
        .post(`/stock/${pvs[key]}/movimentacoes`)
        .set('Authorization', tokenOf(who))
        .send(body);

    const historico = (key: string, query = '') =>
      server()
        .get(`/stock/${pvs[key]}/movimentacoes${query}`)
        .set('Authorization', tokenOf('admin'));

    // Caminho antigo (editor do produto): agora pelo serviço único
    const editarTamanho = (key: string, body: object) =>
      server()
        .patch(`/products/${pPronta}/variants/${vPronta}/sizes/${pvs[key]}`)
        .set('Authorization', tokenOf('admin'))
        .send(body);

    const movimentosDe = (key: string) =>
      prisma.stockMovement.findMany({
        where: { stock: { variantSizeId: pvs[key] } },
        orderBy: { id: 'asc' },
      });

    // Invariante: cada movimento começa onde o anterior terminou e o último
    // termina no estoque atual (nenhuma alteração perdida/sobrescrita)
    const cadeiaConsistente = async (key: string, inicial: number) => {
      const movs = await movimentosDe(key);
      let atual = inicial;
      for (const mov of movs) {
        if (mov.quantidadeAntes !== atual) return false;
        if (mov.quantidadeDepois !== mov.quantidadeAntes + mov.quantidade) {
          return false;
        }
        atual = mov.quantidadeDepois;
      }
      return atual === (await stockOf(key));
    };

    const limparMovimentos = (key: string) =>
      prisma.stockMovement.deleteMany({
        where: { stock: { variantSizeId: pvs[key] } },
      });

    it('visitante 401; CUSTOMER 403 (listar, histórico e movimentar)', async () => {
      await server().get('/stock').expect(401);
      await listar('', 'a').expect(403);
      await server()
        .get(`/stock/${pvs.M}/movimentacoes`)
        .set('Authorization', tokenOf('a'))
        .expect(403);
      await mover('M', { tipo: 'ENTRY', quantidade: 1 }, 'a').expect(403);
    });

    it('listagem consolidada: oferta, tamanho, SKU, quantidades, aceita encomenda e modo', async () => {
      await setStock('M', 5);
      await prisma.stock.update({
        where: { variantSizeId: pvs.M },
        data: { reservado: 2 },
      });

      const { items } = (await listar().expect(200)).body as {
        items: StockItem[];
      };
      const m = items.find((i) => i.variantSizeId === pvs.M)!;
      const enc = items.find((i) => i.variantSizeId === pvs.ENC)!;

      expect(m).toMatchObject({
        produto: { nome: 'E2E Pedido pronta' },
        variante: {
          id: vPronta,
          modelo: 'TORCEDOR',
          manga: 'SHORT',
        },
        tamanho: { nome: 'M' },
        sku: `E2E-M-${STAMP}`,
        quantidade: 5,
        reservado: 2,
        disponivel: 3,
        aceitaEncomenda: false,
        modo: 'PRONTA_ENTREGA',
      });
      expect(enc).toMatchObject({
        aceitaEncomenda: true,
        disponivel: 0,
        modo: 'SOB_ENCOMENDA',
      });

      await setStock('M', 5);
    });

    it('filtros: busca, aceita encomenda, tamanho, sem disponível e disponível baixo', async () => {
      await setStock('M', 5);
      await setStock('G', 0);
      await setStock('P', 2);

      const ids = async (query: string) =>
        ((await listar(query).expect(200)).body as { items: StockItem[] }).items
          .map((i) => i.variantSizeId)
          .filter((id) => Object.values(pvs).includes(id));

      expect(await ids(`?busca=E2E-M-${STAMP}`)).toEqual([pvs.M]);
      expect(await ids('?busca=e2e pedido pronta')).toEqual(
        expect.arrayContaining([pvs.M, pvs.G, pvs.P, pvs['2G']]),
      );
      expect(await ids('?aceitaEncomenda=true')).toEqual(
        expect.arrayContaining([pvs.ENC, pvs.MP]),
      );
      expect(await ids('?aceitaEncomenda=true')).not.toContain(pvs.M);
      expect(await ids('?aceitaEncomenda=false')).toEqual(
        expect.arrayContaining([pvs.M, pvs.MM]),
      );
      expect(await ids('?aceitaEncomenda=false')).not.toContain(pvs.ENC);
      const { sizeId: tamanhoM } =
        await prisma.productVariantSize.findUniqueOrThrow({
          where: { id: pvs.M },
        });
      expect(await ids(`?sizeId=${tamanhoM}`)).toEqual(
        expect.arrayContaining([pvs.M, pvs.ENC, pvs.SNAP]),
      );
      // sem disponível: todo tamanho com disponível 0 (estoque é físico)
      const semDisp = await ids('?semDisponivel=true');
      expect(semDisp).toContain(pvs.G);
      expect(semDisp).toContain(pvs.ENC);
      expect(semDisp).not.toContain(pvs.M);
      const baixo = await ids('?disponivelAte=3');
      expect(baixo).toContain(pvs.P);
      expect(baixo).not.toContain(pvs.G);
      expect(baixo).not.toContain(pvs.M);

      // Filtro antigo por disponibilidade da versão não existe mais
      await listar('?disponibilidade=SOB_ENCOMENDA').expect(400);
    });

    it('entrada, saída e ajuste: quantidades, movimentos e responsável', async () => {
      await setStock('M', 10);
      await limparMovimentos('M');

      let body = (
        await mover('M', {
          tipo: 'ENTRY',
          quantidade: 5,
          observacao: 'Chegada do fornecedor',
        }).expect(201)
      ).body as MovementBody;
      expect(body.estoque).toEqual({
        quantidade: 15,
        reservado: 0,
        disponivel: 15,
      });
      expect(body.movimentacao).toMatchObject({
        tipo: 'ENTRY',
        quantidade: 5,
        quantidadeAntes: 10,
        quantidadeDepois: 15,
        observacao: 'Chegada do fornecedor',
        registradoPor: users.admin.email,
      });

      body = (await mover('M', { tipo: 'EXIT', quantidade: 3 }).expect(201))
        .body as MovementBody;
      expect(body.movimentacao).toMatchObject({
        tipo: 'EXIT',
        quantidade: -3,
        quantidadeAntes: 15,
        quantidadeDepois: 12,
      });

      body = (
        await mover('M', { tipo: 'ADJUSTMENT', quantidade: 7 }).expect(201)
      ).body as MovementBody;
      expect(body.movimentacao).toMatchObject({
        tipo: 'ADJUSTMENT',
        quantidade: -5,
        quantidadeAntes: 12,
        quantidadeDepois: 7,
      });

      // Ajuste para o mesmo total: nenhuma movimentação nova
      body = (
        await mover('M', { tipo: 'ADJUSTMENT', quantidade: 7 }).expect(201)
      ).body as MovementBody;
      expect(body.movimentacao).toBeNull();

      expect(await stockOf('M')).toBe(7);
      expect((await movimentosDe('M')).map((m) => m.tipo)).toEqual([
        'ENTRY',
        'EXIT',
        'ADJUSTMENT',
      ]);
      expect(await cadeiaConsistente('M', 10)).toBe(true);
    });

    it('saída/ajuste respeitam o reservado; estoque insuficiente → 409 sem alterar nada', async () => {
      await setStock('M', 12);
      await prisma.stock.update({
        where: { variantSizeId: pvs.M },
        data: { reservado: 4 },
      });
      const antes = (await movimentosDe('M')).length;

      const saida = await mover('M', { tipo: 'EXIT', quantidade: 9 }).expect(
        409,
      );
      expect((saida.body as { message: string }).message).toBe(
        'Estoque insuficiente: disponível 8 (reservado 4), retirada solicitada 9.',
      );
      const ajuste = await mover('M', {
        tipo: 'ADJUSTMENT',
        quantidade: 3,
      }).expect(409);
      expect((ajuste.body as { message: string }).message).toBe(
        'O novo estoque (3) não pode ser menor que o reservado (4).',
      );

      expect(await stockOf('M')).toBe(12);
      expect(await movimentosDe('M')).toHaveLength(antes);

      await mover('M', { tipo: 'EXIT', quantidade: 8 }).expect(201);
      expect(await stockOf('M')).toBe(4);
      await setStock('M', 5);
    });

    it('tamanho que aceita encomenda também tem estoque físico (movimentação permitida)', async () => {
      await mover('ENC', { tipo: 'ENTRY', quantidade: 5 }).expect(201);

      expect(await stockOf('ENC')).toBe(5);

      // Com estoque, o tamanho passa a ser vendido como pronta entrega
      const { items } = (await listar().expect(200)).body as {
        items: StockItem[];
      };
      expect(items.find((i) => i.variantSizeId === pvs.ENC)).toMatchObject({
        modo: 'PRONTA_ENTREGA',
      });

      await setStock('ENC', 0);
      await limparMovimentos('ENC');
    });

    it.each([
      ['tipo de venda', { tipo: 'SALE', quantidade: 1 }],
      ['tipo de devolução', { tipo: 'RETURN', quantidade: 1 }],
      ['quantidade negativa', { tipo: 'ENTRY', quantidade: -1 }],
      ['entrada zero', { tipo: 'ENTRY', quantidade: 0 }],
      ['saída zero', { tipo: 'EXIT', quantidade: 0 }],
      ['quantidade fracionada', { tipo: 'ENTRY', quantidade: 1.5 }],
      [
        'observação longa',
        { tipo: 'ENTRY', quantidade: 1, observacao: 'A'.repeat(501) },
      ],
      ['campo extra', { tipo: 'ENTRY', quantidade: 1, registradoPor: 'x' }],
    ])('validação: %s → 400', async (_caso, body) => {
      await setStock('M', 5);

      await mover('M', body).expect(400);

      expect(await stockOf('M')).toBe(5);
    });

    it('tamanho inexistente → 404', async () => {
      await server()
        .post('/stock/999999999/movimentacoes')
        .set('Authorization', tokenOf('admin'))
        .send({ tipo: 'ENTRY', quantidade: 1 })
        .expect(404);
      await server()
        .get('/stock/999999999/movimentacoes')
        .set('Authorization', tokenOf('admin'))
        .expect(404);
    });

    it('histórico: mais recente primeiro, paginado, com responsável e referência', async () => {
      await setStock('M', 0);
      await limparMovimentos('M');
      for (const quantidade of [1, 2, 3]) {
        await mover('M', { tipo: 'ENTRY', quantidade }).expect(201);
      }

      const primeira = (await historico('M', '?limit=2').expect(200)).body as {
        items: { quantidade: number; registradoPor: string }[];
        total: number;
        estoque: { quantidade: number };
      };
      expect(primeira.total).toBe(3);
      expect(primeira.items.map((i) => i.quantidade)).toEqual([3, 2]);
      expect(primeira.items[0].registradoPor).toBe(users.admin.email);
      expect(primeira.estoque.quantidade).toBe(6);

      const segunda = (await historico('M', '?limit=2&page=2').expect(200))
        .body as { items: { quantidade: number }[] };
      expect(segunda.items.map((i) => i.quantidade)).toEqual([1]);
    });

    it('venda continua gravando SALE com a referência do pedido (sem responsável)', async () => {
      await setStock('M', 5);
      await limparMovimentos('M');
      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.M,
        quantidade: 2,
      });

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(await stockOf('M')).toBe(3);
      const [venda] = (
        (await historico('M').expect(200)).body as {
          items: { tipo: string; referencia: string; registradoPor: null }[];
        }
      ).items;
      expect(venda).toMatchObject({
        tipo: 'SALE',
        referencia: order.codigo,
        registradoPor: null,
      });
    });

    it('editor do produto: quantidade vira ADJUSTMENT com responsável (fonte única)', async () => {
      await setStock('M', 5);
      await limparMovimentos('M');

      await editarTamanho('M', { quantidade: 9 }).expect(200);

      const [mov] = await movimentosDe('M');
      expect(mov).toMatchObject({
        tipo: 'ADJUSTMENT',
        quantidade: 4,
        quantidadeAntes: 5,
        quantidadeDepois: 9,
        observacao: 'Ajuste manual de estoque.',
        registradoPor: users.admin.email,
      });
    });

    it('editor do produto: total abaixo do reservado → 409 e o SKU alterado junto é desfeito (rollback)', async () => {
      await setStock('M', 6);
      await prisma.stock.update({
        where: { variantSizeId: pvs.M },
        data: { reservado: 3 },
      });

      await editarTamanho('M', {
        sku: `E2E-NOVO-${STAMP}`,
        quantidade: 1,
      }).expect(409);

      const vs = await prisma.productVariantSize.findUniqueOrThrow({
        where: { id: pvs.M },
        include: { estoque: true },
      });
      expect(vs.sku).toBe(`E2E-M-${STAMP}`);
      expect(vs.estoque?.quantidade).toBe(6);
      await setStock('M', 5);
    });

    it.each([
      ['saída (endpoint)', () => mover('M', { tipo: 'EXIT', quantidade: 3 })],
      [
        'entrada (endpoint)',
        () => mover('M', { tipo: 'ENTRY', quantidade: 4 }),
      ],
      [
        'ajuste (endpoint)',
        () => mover('M', { tipo: 'ADJUSTMENT', quantidade: 20 }),
      ],
      [
        'ajuste (editor do produto)',
        () => editarTamanho('M', { quantidade: 20 }),
      ],
    ])(
      'concorrência venda × %s: nenhuma baixa sobrescrita (5 rodadas)',
      async (_caso, acao) => {
        for (let rodada = 0; rodada < 5; rodada++) {
          await setStock('M', 5);
          await limparMovimentos('M');
          await addToCart('a', {
            productId: pPronta,
            variantId: vPronta,
            productSizeId: pvs.M,
            quantidade: 2,
          });

          const [venda, admin] = await Promise.all([createOrder('a'), acao()]);

          expect([201, 409]).toContain(venda.status);
          expect([200, 201, 409]).toContain(admin.status);
          // A venda nunca some: se o pedido saiu, existe o SALE na cadeia
          const tipos = (await movimentosDe('M')).map((m) => m.tipo);
          expect(tipos.includes('SALE')).toBe(venda.status === 201);
          expect(await cadeiaConsistente('M', 5)).toBe(true);
          expect(await stockOf('M')).toBeGreaterThanOrEqual(0);

          await prisma.cartItem.deleteMany({
            where: { cart: { usuarioId: users.a.id } },
          });
        }
      },
    );

    it('CHECKs do banco recusam estoque inválido', async () => {
      await expect(
        prisma.stock.update({
          where: { variantSizeId: pvs.M },
          data: { quantidade: -1 },
        }),
      ).rejects.toThrow(/stocks_quantidade_check/);
      await expect(
        prisma.stock.update({
          where: { variantSizeId: pvs.M },
          data: { quantidade: 1, reservado: 2 },
        }),
      ).rejects.toThrow(/stocks_reservado_quantidade_check/);
      await expect(
        prisma.stock.update({
          where: { variantSizeId: pvs.M },
          data: { reservado: -1 },
        }),
      ).rejects.toThrow(/stocks_reservado_check/);
    });
  });

  /* ----------------- modo de venda por tamanho (pedido real) ----------------- */

  describe('modo de venda por tamanho (estoque + aceitaEncomenda) no pedido', () => {
    // vMisto: disponibilidade legada PRONTA_ENTREGA, prazo 20 dias
    //   MP: P, aceita encomenda, estoque 2
    //   MG: G, aceita encomenda, estoque 0
    //   MM: M, NÃO aceita encomenda, estoque 1
    const MISTO = (key: 'MP' | 'MG' | 'MM') => ({
      productId: pMisto,
      variantId: vMisto,
      productSizeId: pvs[key],
    });

    type CartLine = {
      id: number;
      productSizeId: number;
      modoVenda: string;
      quantidade: number;
    };
    type ModoAlterado = {
      code: string;
      message: string;
      itens: {
        itemId: number;
        tamanho: string;
        quantidade: number;
        quantidadeProntaEntrega: number;
        quantidadeEncomenda: number;
        prazoDias: number | null;
      }[];
    };

    const cartLines = async () =>
      (
        await prisma.cartItem.findMany({
          where: { cart: { usuarioId: users.a.id } },
          orderBy: { id: 'asc' },
        })
      ).map((i) => [i.productSizeId, i.modoVenda, i.quantidade]);

    const itensDoPedido = (orderId: number) =>
      prisma.orderItem
        .findMany({ where: { orderId }, orderBy: { id: 'asc' } })
        .then((rows) =>
          rows.map((i) => [
            i.productSizeId,
            i.modoVenda,
            i.quantidade,
            i.prazoDias,
          ]),
        );

    const saleMovements = (key: string, codigo: string) =>
      prisma.stockMovement.findMany({
        where: {
          stock: { variantSizeId: pvs[key] },
          tipo: StockMovementType.SALE,
          referencia: codigo,
        },
      });

    beforeEach(async () => {
      await prisma.cartItem.deleteMany({
        where: { cart: { usuarioId: users.a.id } },
      });
      await setStock('MP', 2);
      await setStock('MG', 0);
      await setStock('MM', 1);
    });

    it('quantidade acima do estoque: carrinho divide PE + SE; pedido baixa só o PE e grava modo/prazo', async () => {
      await addToCart('a', { ...MISTO('MP'), quantidade: 3 });
      expect(await cartLines()).toEqual([
        [pvs.MP, 'PRONTA_ENTREGA', 2],
        [pvs.MP, 'SOB_ENCOMENDA', 1],
      ]);

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(await itensDoPedido(order.id)).toEqual([
        [pvs.MP, 'PRONTA_ENTREGA', 2, null],
        [pvs.MP, 'SOB_ENCOMENDA', 1, 20],
      ]);
      expect(order.itens.map((i) => i.modoVenda)).toEqual([
        'PRONTA_ENTREGA',
        'SOB_ENCOMENDA',
      ]);
      expect(await stockOf('MP')).toBe(0); // só as 2 de pronta entrega
      const sales = await saleMovements('MP', order.codigo);
      expect(sales).toHaveLength(1);
      expect(sales[0]).toMatchObject({
        quantidade: -2,
        quantidadeAntes: 2,
        quantidadeDepois: 0,
      });
    });

    it('sob encomenda (estoque 0 + aceita) vende sem baixar estoque e sem SALE', async () => {
      await addToCart('a', { ...MISTO('MG'), quantidade: 4 });

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(await itensDoPedido(order.id)).toEqual([
        [pvs.MG, 'SOB_ENCOMENDA', 4, 20],
      ]);
      expect(await stockOf('MG')).toBe(0);
      expect(await saleMovements('MG', order.codigo)).toHaveLength(0);
    });

    it('personalização num tamanho com estoque → sob encomenda, sem consumir estoque', async () => {
      await addToCart('a', {
        ...MISTO('MP'),
        personalizacao: true,
        patchNome: 'SILVA',
        patchNumero: '9',
      });

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(await itensDoPedido(order.id)).toEqual([
        [pvs.MP, 'SOB_ENCOMENDA', 1, 20],
      ]);
      expect(order.itens[0]).toMatchObject({
        personalizacao: true,
        patchNome: 'SILVA',
      });
      expect(await stockOf('MP')).toBe(2);
    });

    it('estoque acabou entre carrinho e checkout: 409 MODO_ALTERADO, nada criado; só conclui com a conversão confirmada', async () => {
      await addToCart('a', { ...MISTO('MP'), quantidade: 2 });
      const [line] = (await prisma.cartItem.findMany({
        where: { cart: { usuarioId: users.a.id } },
      })) as unknown as CartLine[];
      expect(line).toMatchObject({
        modoVenda: 'PRONTA_ENTREGA',
        quantidade: 2,
      });

      // Outra venda levou 1 unidade
      await setStock('MP', 1);
      const ordersAntes = await ordersOf('a');

      const first = (await createOrder('a').expect(409)).body as ModoAlterado;
      expect(first).toMatchObject({
        code: 'MODO_ALTERADO',
        itens: [
          {
            itemId: line.id,
            tamanho: 'P',
            quantidade: 2,
            quantidadeProntaEntrega: 1,
            quantidadeEncomenda: 1,
            prazoDias: 20,
          },
        ],
      });
      expect(await ordersOf('a')).toBe(ordersAntes);
      expect(await stockOf('MP')).toBe(1);
      expect(await cartCount('a')).toBe(1);

      // Confirmação diferente da necessária: continua 409 (não converte)
      await createOrder('a', {
        conversoesConfirmadas: [{ itemId: line.id, quantidadeEncomenda: 2 }],
      }).expect(409);
      expect(await ordersOf('a')).toBe(ordersAntes);

      // Confirmação exata: pedido criado com PE 1 + SE 1
      const order = (
        await createOrder('a', {
          conversoesConfirmadas: [{ itemId: line.id, quantidadeEncomenda: 1 }],
        }).expect(201)
      ).body as OrderBody;

      expect(await itensDoPedido(order.id)).toEqual([
        [pvs.MP, 'PRONTA_ENTREGA', 1, null],
        [pvs.MP, 'SOB_ENCOMENDA', 1, 20],
      ]);
      expect(await stockOf('MP')).toBe(0);
      expect(await saleMovements('MP', order.codigo)).toHaveLength(1);
      expect(await cartCount('a')).toBe(0);
    });

    it('estoque acabou e o tamanho NÃO aceita encomenda: 409 de estoque (sem oferta de conversão)', async () => {
      await addToCart('a', MISTO('MM'));
      await setStock('MM', 0);

      const response = await createOrder('a').expect(409);

      expect(response.body).toMatchObject({
        message: 'E2E Pedido misto: sem estoque disponível para o tamanho M.',
      });
      expect((response.body as { code?: string }).code).toBeUndefined();
      expect(await cartCount('a')).toBe(1);
    });

    it('linha sob encomenda de tamanho que deixou de aceitar encomenda → 409', async () => {
      await addToCart('a', MISTO('MG'));
      await prisma.productVariantSize.update({
        where: { id: pvs.MG },
        data: { aceitaEncomenda: false },
      });

      try {
        const response = await createOrder('a').expect(409);

        expect(response.body).toMatchObject({
          message:
            'E2E Pedido misto: O tamanho G não aceita mais encomenda. Remova-o do carrinho.',
        });
      } finally {
        await prisma.productVariantSize.update({
          where: { id: pvs.MG },
          data: { aceitaEncomenda: true },
        });
      }
    });

    it('cotação de frete aceita o carrinho com linhas PE + SE do mesmo tamanho', async () => {
      await addToCart('a', { ...MISTO('MP'), quantidade: 3 });

      await server()
        .post('/shipping/quote')
        .set('Authorization', tokenOf('a'))
        .send({ cep: '80010-000' })
        .expect(200);
    });
  });

  describe('consulta de pedidos (GET /orders e /orders/:id)', () => {
    let b1: OrderBody;
    let b2: OrderBody;

    type Summary = {
      id: number;
      codigo: string;
      createdAt: string;
      cliente?: { id: number; email: string };
    };

    const get = (who: 'a' | 'b' | 'admin', url: string) =>
      server().get(url).set('Authorization', tokenOf(who));

    // Corpo da resposta 200 (tipado como unknown; cada teste faz o cast)
    const getBody = async (
      who: 'a' | 'b' | 'admin',
      url: string,
    ): Promise<unknown> => {
      const response = await get(who, url).expect(200);

      return response.body as unknown;
    };

    beforeAll(async () => {
      // B: 1º pedido (sob encomenda) e 2º (pronta entrega com patch)
      await addToCart('b', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });
      b1 = (await createOrder('b').expect(201)).body as OrderBody;

      await setStock('M', 5);
      await addToCart('b', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.M,
        patchId,
      });
      b2 = (await createOrder('b').expect(201)).body as OrderBody;
    });

    it('sem token → 401', async () => {
      await server().get('/orders').expect(401);
      await server().get(`/orders/${b1.id}`).expect(401);
    });

    it('CUSTOMER lista somente os próprios pedidos, mais recentes primeiro', async () => {
      const body = await getBody('b', '/orders');
      const { items, total } = body as { items: Summary[]; total: number };

      const doB = await prisma.order.findMany({
        where: { usuarioId: users.b.id },
        select: { codigo: true },
      });

      expect(total).toBe(doB.length);
      expect(items.map((o) => o.codigo).sort()).toEqual(
        doB.map((o) => o.codigo).sort(),
      );
      expect(items[0].codigo).toBe(b2.codigo);

      const datas = items.map((o) => new Date(o.createdAt).getTime());
      expect([...datas].sort((x, y) => y - x)).toEqual(datas);
      expect(items[0]).not.toHaveProperty('cliente');
    });

    it('CUSTOMER não vê pedidos de outro usuário (lista e consulta → 404)', async () => {
      const body = await getBody('a', '/orders');
      const codigos = (body as { items: Summary[] }).items.map((o) => o.codigo);

      expect(codigos).not.toContain(b1.codigo);
      expect(codigos).not.toContain(b2.codigo);

      const response = await get('a', `/orders/${b2.id}`).expect(404);
      expect(response.body).toMatchObject({
        message: 'Pedido não encontrado.',
      });
    });

    it('CUSTOMER consulta o próprio pedido com snapshot completo', async () => {
      const body = await getBody('b', `/orders/${b2.id}`);
      const order = body as OrderBody & { cliente?: unknown };

      expect(order).toMatchObject({
        codigo: b2.codigo,
        status: 'PENDING',
        subtotal: b2.subtotal,
        desconto: 0,
        frete: 0,
        total: b2.total,
        entrega: {
          destinatario: 'Cliente b',
          endereco: 'Rua XV de Novembro',
          numero: '100',
          bairro: 'Centro',
          cidade: 'Curitiba',
          estado: 'PR',
          cep: '80010-000',
          pais: 'Brasil',
        },
        pagamento: { metodo: 'PIX', status: 'PENDING', valor: b2.total },
        historico: [{ status: 'PENDING', descricao: 'Pedido criado.' }],
      });
      expect(order.itens).toEqual([
        expect.objectContaining({
          nomeProduto: 'E2E Pedido pronta',
          variante: 'Torcedor · Manga curta',
          tamanho: 'M',
          sku: `E2E-M-${STAMP}`,
          quantidade: 1,
          precoUnitario: 100 + 25,
          subtotal: 100 + 25,
          patchId,
          nomePatch: 'E2E Libertadores',
          precoPatch: 25,
          personalizacao: false,
          patchNome: null,
          patchNumero: null,
          prazoDias: null,
        }),
      ]);
      expect(order).not.toHaveProperty('cliente');
    });

    it('pedido sob encomenda mantém o prazo na consulta', async () => {
      const body = await getBody('b', `/orders/${b1.id}`);

      expect((body as OrderBody).itens[0]).toMatchObject({
        sku: `SNAP-P${pSnap}-V${vSnap}-S${pvs.SNAP}`,
        variante: 'Retrô',
        personalizacao: false,
        patchNome: null,
      });
    });

    it('ADMIN lista todos os pedidos (com o cliente)', async () => {
      const body = await getBody('admin', '/orders');
      const { items, total } = body as { items: Summary[]; total: number };

      expect(total).toBe(await prisma.order.count());
      expect(items).toHaveLength(total);

      const codigos = items.map((o) => o.codigo);
      expect(codigos).toEqual(expect.arrayContaining([b1.codigo, b2.codigo]));

      const doA = await prisma.order.findFirstOrThrow({
        where: { usuarioId: users.a.id },
      });
      expect(codigos).toContain(doA.codigo);

      expect(items.find((o) => o.codigo === b2.codigo)?.cliente).toMatchObject({
        id: users.b.id,
        email: users.b.email,
      });

      const datas = items.map((o) => new Date(o.createdAt).getTime());
      expect([...datas].sort((x, y) => y - x)).toEqual(datas);
    });

    it('ADMIN consulta qualquer pedido', async () => {
      const body = await getBody('admin', `/orders/${b2.id}`);

      expect(body).toMatchObject({
        codigo: b2.codigo,
        cliente: { id: users.b.id, email: users.b.email },
      });
    });

    it('pedido inexistente → 404 (CUSTOMER e ADMIN)', async () => {
      await get('b', '/orders/999999999').expect(404);
      await get('admin', '/orders/999999999').expect(404);
    });

    it('consulta não recalcula: mudar o catálogo não altera o pedido', async () => {
      await prisma.productVariant.update({
        where: { id: vPronta },
        data: { preco: 999 },
      });

      try {
        const body = await getBody('b', `/orders/${b2.id}`);

        expect((body as OrderBody).itens[0].precoUnitario).toBe(100 + 25);
        expect((body as OrderBody).total).toBe(b2.total);
      } finally {
        await prisma.productVariant.update({
          where: { id: vPronta },
          data: { preco: 100 },
        });
      }
    });
  });

  /* ------------------------------ frete ------------------------------ */

  describe('frete (POST /shipping/quote e recálculo no POST /orders)', () => {
    type QuoteBody = {
      cep: string;
      subtotal: number;
      frete: number;
      total: number;
      freteGratis: boolean;
      faltaParaFreteGratis: number;
      distanciaKm: number | null;
      faixa: string;
    };

    const quote = (who: 'a' | 'b' | 'admin', body: object) =>
      server()
        .post('/shipping/quote')
        .set('Authorization', tokenOf(who))
        .send(body);

    beforeEach(() => {
      shipping.config = { ...REGRA_COMERCIAL };
    });

    it('sem token → 401', async () => {
      await server()
        .post('/shipping/quote')
        .send({ cep: '80010000' })
        .expect(401);
    });

    it('calcula com o carrinho real: subtotal do servidor + faixa por distância', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      const response = await quote('a', {
        cep: '80010-000',
        enderecoId: addresses.a,
      }).expect(200);

      expect(response.body as QuoteBody).toEqual({
        resultado: 'CALCULADO',
        cep: '80010000',
        cidade: 'Curitiba',
        uf: 'PR',
        subtotal: 80,
        frete: 10,
        total: 90,
        freteGratis: false,
        faltaParaFreteGratis: 220.01,
        distanciaKm: 5,
        faixa: 'FAIXA_1',
        modalidade: {
          codigo: 'ENTREGA_LOCAL',
          nome: 'Entrega local',
          prazoDiasUteis: null,
        },
      });

      // Cotação não grava nada: carrinho intacto
      expect(await cartCount('a')).toBe(1);
    });

    it('subtotal vem do preço atual do servidor (não do valor guardado no carrinho)', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });
      await prisma.productVariant.update({
        where: { id: vSnap },
        data: { preco: 90 },
      });

      try {
        const response = await quote('a', {
          cep: '80010000',
          enderecoId: addresses.a,
        }).expect(200);

        expect(response.body as QuoteBody).toMatchObject({
          subtotal: 90,
          frete: 10,
          total: 100,
        });
      } finally {
        await prisma.productVariant.update({
          where: { id: vSnap },
          data: { preco: 80 },
        });
      }
    });

    it('acima de R$ 300: frete grátis mesmo acima de 10 km', async () => {
      shipping.destinoKm = 25;
      await addToCart('a', {
        productId: pEncomenda,
        variantId: vEncomenda,
        productSizeId: pvs.ENC,
        quantidade: 3,
      });

      const response = await quote('a', {
        cep: '80010000',
        enderecoId: addresses.a,
      }).expect(200);

      expect(response.body as QuoteBody).toMatchObject({
        subtotal: 450,
        frete: 0,
        total: 450,
        freteGratis: true,
        distanciaKm: 25,
        faixa: 'GRATIS',
      });
    });

    it('subtotal/frete enviados pelo cliente → 400', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      await quote('a', { cep: '80010000', subtotal: 999 }).expect(400);
      await quote('a', { cep: '80010000', frete: 0 }).expect(400);
    });

    it('carrinho vazio → 400 (mesma regra do pedido)', async () => {
      const response = await quote('a', {
        cep: '80010000',
        enderecoId: addresses.a,
      }).expect(400);

      expect(response.body).toMatchObject({
        message: 'Seu carrinho está vazio.',
      });
    });

    it('CEP inválido → 400', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      await quote('a', { cep: '8001' }).expect(400);
    });

    it('configuração real do Setting é usada (origem 83321090 e faixas)', async () => {
      shipping.mode = 'real';
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      const response = await quote('a', {
        cep: '80010000',
        enderecoId: addresses.a,
      }).expect(200);

      expect(response.body as QuoteBody).toMatchObject({
        subtotal: 80,
        frete: 10,
        total: 90,
        faixa: 'FAIXA_1',
      });
      expect(shipping.consultados).toContain('80010000');
    });

    it('fora da cobertura → OUTRA_CIDADE, sem valor (cotação)', async () => {
      shipping.destinoCidade = 'Ponta Grossa';
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      const response = await quote('a', {
        cep: '80010000',
        enderecoId: addresses.a,
      }).expect(200);

      expect(response.body).toMatchObject({
        resultado: 'OUTRA_CIDADE',
        cidade: 'Ponta Grossa',
        frete: null,
        total: null,
      });
    });

    it('R$ 600 fora da cobertura → OUTRA_CIDADE, não vira frete grátis', async () => {
      shipping.destinoCidade = 'Londrina';
      await addToCart('a', {
        productId: pEncomenda,
        variantId: vEncomenda,
        productSizeId: pvs.ENC,
        quantidade: 4,
      });

      const response = await quote('a', {
        cep: '80010000',
        enderecoId: addresses.a,
      }).expect(200);

      expect(response.body).toMatchObject({
        resultado: 'OUTRA_CIDADE',
        frete: null,
      });
    });

    it('POST /orders recalcula o frete: a distância atual prevalece sobre a cotação anterior', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      const cotacao = (
        await quote('a', { cep: '80010000', enderecoId: addresses.a }).expect(
          200,
        )
      ).body as QuoteBody;
      expect(cotacao.frete).toBe(10);

      shipping.destinoKm = 12; // mudou entre a cotação e a confirmação

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(order).toMatchObject({ subtotal: 80, frete: 20, total: 100 });
      expect(order.pagamento.valor).toBe(100);

      const db = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(Number(db.frete)).toBe(20);
      expect(Number(db.total)).toBe(100);
    });

    it('POST /orders acima de R$ 300 → frete 0', async () => {
      shipping.destinoKm = 25;
      await addToCart('a', {
        productId: pEncomenda,
        variantId: vEncomenda,
        productSizeId: pvs.ENC,
        quantidade: 3,
      });

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(order).toMatchObject({ subtotal: 450, frete: 0, total: 450 });
    });

    it('POST /orders com frete não configurado → 503, nada é criado e o carrinho fica intacto', async () => {
      shipping.mode = 'missing';
      await setStock('M', 5);
      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.M,
      });

      const ordersAntes = await ordersOf('a');

      await createOrder('a').expect(503);

      expect(await ordersOf('a')).toBe(ordersAntes);
      expect(await stockOf('M')).toBe(5);
      expect(await cartCount('a')).toBe(1);
    });

    it.each([
      [
        'fora da cobertura',
        () => {
          shipping.destinoCidade = 'Ponta Grossa';
        },
        409,
      ],
      [
        'rota acima de 25 km (a combinar)',
        () => {
          shipping.destinoKm = 25.01;
        },
        409,
      ],
      [
        'rota indisponível',
        () => {
          shipping.rotaError = new ServiceUnavailableException('rota');
        },
        503,
      ],
      [
        'cota diária de rotas esgotada',
        () => {
          shipping.rotaError = new ConsultaNaoRealizadaException(
            { statusCode: 429, code: 'COTA_DIARIA_FRETE' },
            429,
          );
        },
        429,
      ],
      [
        'provedor de CEP indisponível',
        () => {
          shipping.providerError = new ServiceUnavailableException(
            'O serviço de localização de CEP está indisponível no momento.',
          );
        },
        503,
      ],
    ])(
      'POST /orders %s → %i: sem pedido, estoque e carrinho intactos',
      async (_caso, preparar, status) => {
        await setStock('M', 5);
        await addToCart('a', {
          productId: pPronta,
          variantId: vPronta,
          productSizeId: pvs.M,
        });

        preparar();

        const ordersAntes = await ordersOf('a');
        const movementsAntes = await prisma.stockMovement.count();

        await createOrder('a').expect(status);

        expect(await ordersOf('a')).toBe(ordersAntes);
        expect(await prisma.stockMovement.count()).toBe(movementsAntes);
        expect(await stockOf('M')).toBe(5);
        expect(await cartCount('a')).toBe(1);
      },
    );

    /* ------- trava de confirmação: totalEsperado ------- */

    it('totalEsperado igual ao recalculado → 201 (pedido criado normalmente)', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      const cotacao = (
        await quote('a', { cep: '80010000', enderecoId: addresses.a }).expect(
          200,
        )
      ).body as QuoteBody;

      const order = (
        await createOrder('a', { totalEsperado: cotacao.total }).expect(201)
      ).body as OrderBody;

      expect(order.total).toBe(cotacao.total);
      expect(await cartCount('a')).toBe(0);
    });

    it('preço mudou depois da cotação → 409 TOTAL_ALTERADO com os novos valores; nada muda; reenvio com o novo total → 201', async () => {
      await setStock('M', 5);
      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.M,
      });

      const cotacao = (
        await quote('a', { cep: '80010000', enderecoId: addresses.a }).expect(
          200,
        )
      ).body as QuoteBody;
      const { preco } = await prisma.productVariant.findUniqueOrThrow({
        where: { id: vPronta },
      });

      // Preço alterado entre a revisão e a confirmação
      await prisma.productVariant.update({
        where: { id: vPronta },
        data: { preco: Number(preco) + 10 },
      });

      try {
        const ordersAntes = await ordersOf('a');
        const movementsAntes = await prisma.stockMovement.count();
        const paymentsAntes = await prisma.payment.count();

        const conflito = await createOrder('a', {
          totalEsperado: cotacao.total,
        }).expect(409);

        expect(conflito.body).toEqual({
          statusCode: 409,
          code: 'TOTAL_ALTERADO',
          message:
            'O total do pedido mudou desde a sua revisão. Confira os novos valores e confirme para continuar.',
          subtotal: cotacao.subtotal + 10,
          frete: cotacao.frete,
          total: cotacao.total + 10,
        });

        // Nenhum efeito: pedido, pagamento, estoque, movimentação, carrinho
        expect(await ordersOf('a')).toBe(ordersAntes);
        expect(await prisma.payment.count()).toBe(paymentsAntes);
        expect(await prisma.stockMovement.count()).toBe(movementsAntes);
        expect(await stockOf('M')).toBe(5);
        expect(await cartCount('a')).toBe(1);

        // O cliente confirma o novo total
        const novoTotal = (conflito.body as { total: number }).total;
        const order = (
          await createOrder('a', { totalEsperado: novoTotal }).expect(201)
        ).body as OrderBody;

        expect(order.total).toBe(novoTotal);
        expect(await stockOf('M')).toBe(4);
        expect(await cartCount('a')).toBe(0);
      } finally {
        await prisma.productVariant.update({
          where: { id: vPronta },
          data: { preco },
        });
      }
    });

    it('frete mudou depois da cotação → 409 TOTAL_ALTERADO (não só preço)', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });

      const cotacao = (
        await quote('a', { cep: '80010000', enderecoId: addresses.a }).expect(
          200,
        )
      ).body as QuoteBody;
      shipping.destinoKm = 12; // outra faixa

      const ordersAntes = await ordersOf('a');
      const conflito = await createOrder('a', {
        totalEsperado: cotacao.total,
      }).expect(409);

      expect(conflito.body).toMatchObject({
        code: 'TOTAL_ALTERADO',
        subtotal: 80,
        frete: 20,
        total: 100,
      });
      expect(await ordersOf('a')).toBe(ordersAntes);
      expect(await cartCount('a')).toBe(1);
    });

    it('totalEsperado não enviado → comportamento anterior (cria com o total atual)', async () => {
      await addToCart('a', {
        productId: pSnap,
        variantId: vSnap,
        productSizeId: pvs.SNAP,
      });
      await quote('a', { cep: '80010000', enderecoId: addresses.a }).expect(
        200,
      );
      shipping.destinoKm = 12;

      const order = (await createOrder('a').expect(201)).body as OrderBody;

      expect(order).toMatchObject({ subtotal: 80, frete: 20, total: 100 });
    });

    /* ------- provedor real (opcional: SHIPPING_LIVE_TESTS=1) ------- */

    const describeLive =
      process.env.SHIPPING_LIVE_TESTS === '1' ? describe : describe.skip;

    describeLive('provedor real (AwesomeAPI) + Setting real do banco', () => {
      const liveResolver = new CachedCepLocationResolver(
        new AwesomeApiCepLocationResolver(),
      );

      beforeEach(() => {
        shipping.mode = 'real';
        shipping.live = liveResolver;
      });

      // Sem endereço: só a cobertura do CEP
      const cotar = async (
        cep: string,
        status: number,
        enderecoId?: number,
      ) => {
        const response = await quote('a', { cep, enderecoId }).expect(status);

        console.log(
          `[cotação real] CEP ${cep} → HTTP ${status}: ${JSON.stringify(response.body)}`,
        );

        return response.body as QuoteBody;
      };

      it('CEP da própria origem (Pinhais) → COBERTO', async () => {
        await addToCart('a', {
          productId: pSnap,
          variantId: vSnap,
          productSizeId: pvs.SNAP,
        });

        expect(await cotar('83321090', 200)).toMatchObject({
          resultado: 'COBERTO',
          subtotal: 80,
          frete: null,
        });
      });

      it.each(['80010000', '81530000', '82590300', '83005000'])(
        'CEP %s (cobertura) → COBERTO, sem valor',
        async (cep) => {
          await addToCart('a', {
            productId: pSnap,
            variantId: vSnap,
            productSizeId: pvs.SNAP,
          });

          expect(await cotar(cep, 200)).toMatchObject({
            resultado: 'COBERTO',
            frete: null,
          });
        },
      );

      it('acima de R$ 300 em Curitiba → grátis', async () => {
        await addToCart('a', {
          productId: pEncomenda,
          variantId: vEncomenda,
          productSizeId: pvs.ENC,
          quantidade: 3,
        });

        expect(await cotar('80010000', 200, addresses.a)).toMatchObject({
          frete: 0,
          freteGratis: true,
        });
      });

      it('Ponta Grossa (fora da cobertura) → OUTRA_CIDADE', async () => {
        await addToCart('a', {
          productId: pSnap,
          variantId: vSnap,
          productSizeId: pvs.SNAP,
        });

        expect(await cotar('84010000', 200)).toMatchObject({
          resultado: 'OUTRA_CIDADE',
        });
      });

      it('CEP inexistente → 400', async () => {
        await addToCart('a', {
          productId: pSnap,
          variantId: vSnap,
          productSizeId: pvs.SNAP,
        });

        await cotar('99999999', 400);
      });

      it('pedido real recalcula o frete pelo provedor real', async () => {
        await addToCart('a', {
          productId: pSnap,
          variantId: vSnap,
          productSizeId: pvs.SNAP,
        });

        const cotacao = await cotar('80010000', 200, addresses.a);
        const order = (await createOrder('a').expect(201)).body as OrderBody;

        console.log(
          `[pedido real] ${order.codigo}: subtotal ${order.subtotal} + frete ${order.frete} = ${order.total}`,
        );

        expect(order.frete).toBe(cotacao.frete);
        expect(order.total).toBe(80 + cotacao.frete);
      });
    });
  });

  /* -------------------------------------------------------------- */

  describe('estoque: concorrência, cancelamento e pagamento após cancelamento', () => {
    type Key = 'CA' | 'CB' | 'CC' | 'CANC';
    type OrderRef = { id: number; codigo: string };

    const conc = (key: Key, extra: object = {}) => ({
      productId: pConc,
      variantId: vConc,
      productSizeId: pvs[key],
      ...extra,
    });

    const LINK = 'https://checkout.infinitepay.io/loja-ficticia/e2e';

    // Serviços reais do módulo de teste (InfinitePay simulada)
    const checkout = () => app.get(CreateCheckoutService);
    const confirmacao = () => app.get(ConfirmPaymentService);

    const cancelar = (id: number) =>
      server()
        .patch(`/orders/${id}/status`)
        .set('Authorization', tokenOf('admin'))
        .send({ status: 'CANCELED', observacao: 'Teste E2E.' });

    const movimentos = (codigo: string, tipo: StockMovementType) =>
      prisma.stockMovement.count({ where: { referencia: codigo, tipo } });

    const novoPedido = async (key: Key = 'CANC') => {
      await addToCart('a', conc(key));

      return (await createOrder('a').expect(201)).body as OrderRef;
    };

    beforeEach(() => {
      infinitePay.createLink.mockReset();
      infinitePay.paymentCheck.mockReset();
      infinitePay.createLink.mockResolvedValue({ url: LINK });
    });

    it('vários tamanhos em ordens opostas, pedidos simultâneos: todos concluem (sem 500/deadlock) e o saldo bate', async () => {
      const RODADAS = 12;
      for (const key of ['CA', 'CB', 'CC'] as const) await setStock(key, 100);
      const antes = (await tempMovements()).length;

      for (let rodada = 0; rodada < RODADAS; rodada++) {
        // Mesmos tamanhos, ordem inversa no carrinho de cada cliente
        for (const key of ['CA', 'CB', 'CC'] as const) {
          await addToCart('a', conc(key));
        }
        for (const key of ['CC', 'CB', 'CA'] as const) {
          await addToCart('b', conc(key));
        }

        const responses = await Promise.all([
          createOrder('a'),
          createOrder('b'),
        ]);

        expect(responses.map((response) => response.status)).toEqual([
          201, 201,
        ]);
        // Limite de 3 pedidos abertos por cliente não é o alvo aqui
        await arquivarAbertos();
      }

      for (const key of ['CA', 'CB', 'CC'] as const) {
        expect(await stockOf(key)).toBe(100 - 2 * RODADAS);
      }

      const novos = (await tempMovements()).slice(antes);
      expect(novos).toHaveLength(3 * 2 * RODADAS);
      for (const movimento of novos) {
        expect(movimento).toMatchObject({
          tipo: StockMovementType.SALE,
          quantidade: -1,
          quantidadeDepois: movimento.quantidadeAntes - 1,
        });
      }
    }, 120000);

    it('dois clientes pela última unidade (pedido com dois tamanhos): um conclui, o outro recebe 409 e nada dele é baixado', async () => {
      await setStock('CA', 10);
      await setStock('CB', 1);

      // Os dois levam CA (baixado primeiro) e disputam a última unidade de CB
      for (const who of ['a', 'b'] as const) {
        await addToCart(who, conc('CA'));
        await addToCart(who, conc('CB'));
      }
      const antes = (await tempMovements()).length;
      const pedidosAntes = (await ordersOf('a')) + (await ordersOf('b'));

      const responses = await Promise.all([createOrder('a'), createOrder('b')]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      // Baixa de CA do perdedor desfeita junto com a transação
      expect(await stockOf('CA')).toBe(9);
      expect(await stockOf('CB')).toBe(0);
      expect((await tempMovements()).slice(antes)).toHaveLength(2);
      expect((await ordersOf('a')) + (await ordersOf('b'))).toBe(
        pedidosAntes + 1,
      );
      // Perdedor mantém o carrinho inteiro
      expect([await cartCount('a'), await cartCount('b')].sort()).toEqual([
        0, 2,
      ]);
    });

    it('várias linhas do mesmo tamanho (com e sem patch) somam no mesmo estoque: o backend barra o excedente', async () => {
      await setStock('P', 2);

      await addToCart('a', {
        productId: pPronta,
        variantId: vPronta,
        productSizeId: pvs.P,
        quantidade: 2,
      });

      const response = await server()
        .post('/cart/items')
        .set('Authorization', tokenOf('a'))
        .send({
          productId: pPronta,
          variantId: vPronta,
          productSizeId: pvs.P,
          patchId,
          quantidade: 1,
        })
        .expect(409);

      expect((response.body as { message: string }).message).toMatch(
        /Disponível: 2 \(já no carrinho: 2\)/,
      );
      expect(await cartCount('a')).toBe(1);
      expect(await stockOf('P')).toBe(2);
    });

    it('link de pagamento de pedido cancelado → 409, sem nova chamada nem reaproveitamento do link antigo', async () => {
      const order = await novoPedido();

      await expect(checkout().execute(users.a, order.id)).resolves.toEqual({
        checkoutUrl: LINK,
        reaproveitado: false,
      });
      await cancelar(order.id).expect(200);

      await expect(checkout().execute(users.a, order.id)).rejects.toThrow(
        PEDIDO_SEM_PAGAMENTO,
      );
      expect(infinitePay.createLink).toHaveBeenCalledTimes(1);
    });

    it('cancelado DURANTE a geração do link: o link não é gravado nem devolvido; estoque volta uma vez', async () => {
      const order = await novoPedido();
      const estoqueAntes = await stockOf('CANC');

      infinitePay.createLink.mockImplementationOnce(async () => {
        await cancelar(order.id).expect(200);

        return { url: LINK };
      });

      await expect(checkout().execute(users.a, order.id)).rejects.toThrow(
        PEDIDO_SEM_PAGAMENTO,
      );

      const db = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { pagamento: true, historico: true },
      });
      expect(db.status).toBe('CANCELED');
      expect(db.pagamento?.checkoutUrl).toBeNull();
      expect(
        db.historico.some((entry) => entry.status === 'WAITING_PAYMENT'),
      ).toBe(false);
      expect(await stockOf('CANC')).toBe(estoqueAntes + 1);
      expect(
        await movimentos(order.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(1);
    });

    it('pagamento confirmado depois do cancelamento: pedido não avança, estoque não muda, alerta único e visível no painel', async () => {
      const order = await novoPedido();
      await checkout().execute(users.a, order.id);
      const { gatewayOrderNsu } = await prisma.payment.findUniqueOrThrow({
        where: { orderId: order.id },
      });

      await cancelar(order.id).expect(200);
      const estoqueCancelado = await stockOf('CANC');

      const { total } = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      infinitePay.paymentCheck.mockResolvedValue({
        success: true,
        paid: true,
        amount: toCents(total),
        paidAmount: toCents(total),
        installments: 1,
        captureMethod: 'pix',
      });
      const aviso = {
        orderNsu: gatewayOrderNsu!,
        transactionNsu: `tx-e2e-${STAMP}`,
        slug: `slug-e2e-${STAMP}`,
      };

      await expect(confirmacao().verify(aviso, 'webhook')).resolves.toEqual({
        resultado: 'PAGO_EM_PEDIDO_CANCELADO',
        orderId: order.id,
      });
      // Reenvio do webhook: nada muda de novo
      await expect(
        confirmacao().verify(aviso, 'webhook'),
      ).resolves.toMatchObject({ resultado: 'JA_CONFIRMADO' });

      const db = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { pagamento: true, historico: true },
      });
      expect(db.status).toBe('CANCELED');
      expect(db.pagamento?.status).toBe('PAID');
      // Nem nova baixa nem nova devolução
      expect(await stockOf('CANC')).toBe(estoqueCancelado);
      expect(await movimentos(order.codigo, StockMovementType.SALE)).toBe(1);
      expect(
        await movimentos(order.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(1);
      expect(
        db.historico.filter(
          (entry) =>
            entry.usuario === 'InfinitePay' &&
            entry.descricao.startsWith('ATENÇÃO'),
        ),
      ).toHaveLength(1);

      // Painel: filtro, total e motivo
      type Lista = {
        items: {
          id: number;
          atencaoPagamento?: boolean;
          motivosAtencaoPagamento?: { codigo: string }[];
        }[];
        atencaoPagamentoTotal?: number;
        total: number;
      };
      const lista = (
        await server()
          .get('/orders')
          .query({ pagina: 1, porPagina: 100, atencaoPagamento: 'true' })
          .set('Authorization', tokenOf('admin'))
          .expect(200)
      ).body as Lista;

      expect(lista.items.map((item) => item.id)).toContain(order.id);
      expect(lista.items.every((item) => item.atencaoPagamento)).toBe(true);
      expect(lista.atencaoPagamentoTotal).toBeGreaterThanOrEqual(1);
      expect(
        lista.items.find((item) => item.id === order.id)
          ?.motivosAtencaoPagamento,
      ).toEqual([
        expect.objectContaining({ codigo: 'PAGO_EM_PEDIDO_CANCELADO' }),
      ]);

      const detalhe = (
        await server()
          .get(`/orders/${order.id}`)
          .set('Authorization', tokenOf('admin'))
          .expect(200)
      ).body as Lista['items'][number];
      expect(detalhe.atencaoPagamento).toBe(true);
      expect(detalhe.motivosAtencaoPagamento?.[0]?.codigo).toBe(
        'PAGO_EM_PEDIDO_CANCELADO',
      );

      // Cliente: nem filtro, nem indicador, nem total
      const doCliente = (
        await server()
          .get('/orders')
          .query({ pagina: 1, atencaoPagamento: 'true' })
          .set('Authorization', tokenOf('a'))
          .expect(200)
      ).body as Lista;
      expect(doCliente).not.toHaveProperty('atencaoPagamentoTotal');
      // Filtro ignorado: o total é o de todos os pedidos do cliente
      expect(doCliente.total).toBe(await ordersOf('a'));
      for (const item of doCliente.items) {
        expect(item).not.toHaveProperty('atencaoPagamento');
        expect(item).not.toHaveProperty('motivosAtencaoPagamento');
      }
    });
  });

  /* -------------------------------------------------------------- */

  describe('expiração automática, limite de pedidos abertos e cancelamento pelo cliente', () => {
    type Key = 'CA' | 'CB' | 'CC' | 'CANC';
    type OrderRef = { id: number; codigo: string; total: number };

    const MIN = 60 * 1000;
    const LINK = 'https://checkout.infinitepay.io/loja-ficticia/e2e-exp';
    const item = (key: Key) => ({
      productId: pConc,
      variantId: vConc,
      productSizeId: pvs[key],
    });

    const expirar = () => app.get(ExpireOrdersService);
    const checkout = () => app.get(CreateCheckoutService);
    const confirmacao = () => app.get(ConfirmPaymentService);

    const novoPedido = async (
      who: 'a' | 'b' = 'a',
      key: Key = 'CANC',
      metodoPagamento = 'PIX',
    ) => {
      await addToCart(who, item(key));

      return (await createOrder(who, { metodoPagamento }).expect(201))
        .body as OrderRef;
    };

    const movimentos = (codigo: string, tipo: StockMovementType) =>
      prisma.stockMovement.count({ where: { referencia: codigo, tipo } });

    const pedidoDb = (id: number) =>
      prisma.order.findUniqueOrThrow({
        where: { id },
        include: { pagamento: true, historico: { orderBy: { id: 'asc' } } },
      });

    /** Prazo (e validade do link) no passado, além da carência de 30 min. */
    const vencer = async (id: number, minutosAtras = 31) => {
      const passado = new Date(Date.now() - minutosAtras * MIN);

      await prisma.order.update({
        where: { id },
        data: { expiraEm: passado },
      });
      await prisma.payment.updateMany({
        where: { orderId: id, linkValidoAte: { not: null } },
        data: { linkValidoAte: passado },
      });
    };

    const gerarLink = (id: number, who: 'a' | 'b' = 'a') =>
      checkout().execute(users[who], id);

    const pago = (total: number) => ({
      success: true,
      paid: true,
      amount: toCents(total),
      paidAmount: toCents(total),
      installments: 1,
      captureMethod: 'pix',
    });

    const aviso = async (id: number, transactionNsu = 'tx-e2e-1') => {
      const { pagamento } = await pedidoDb(id);

      return {
        orderNsu: pagamento!.gatewayOrderNsu!,
        transactionNsu,
        slug: 'slug-e2e',
      };
    };

    const cancelarComoCliente = (id: number, who: 'a' | 'b' = 'a') =>
      server()
        .post(`/orders/${id}/cancelamento`)
        .set('Authorization', tokenOf(who));

    beforeEach(async () => {
      infinitePay.createLink.mockReset();
      infinitePay.paymentCheck.mockReset();
      infinitePay.createLink.mockResolvedValue({ url: LINK });
      await setStock('CANC', 50);
      // Cada teste começa sem pedidos abertos (inclusive os de blocos anteriores)
      await arquivarAbertos(new Date(0));
    });

    it('prazo gravado na criação: Pix 2 horas e cartão 24 horas', async () => {
      const antes = Date.now();
      const pix = await novoPedido('a', 'CANC', 'PIX');
      const cartao = await novoPedido('a', 'CANC', 'CREDIT_CARD');
      const depois = Date.now();

      const prazo = async (id: number) =>
        (await pedidoDb(id)).expiraEm!.getTime();

      expect(await prazo(pix.id)).toBeGreaterThanOrEqual(antes + 120 * MIN);
      expect(await prazo(pix.id)).toBeLessThanOrEqual(depois + 120 * MIN);
      expect(await prazo(cartao.id)).toBeGreaterThanOrEqual(
        antes + 24 * 60 * MIN,
      );
      expect(await prazo(cartao.id)).toBeLessThanOrEqual(
        depois + 24 * 60 * MIN,
      );

      // Cliente vê o prazo e a opção de cancelar
      const resposta = await server()
        .get(`/orders/${pix.id}`)
        .set('Authorization', tokenOf('a'))
        .expect(200);
      expect(resposta.body).toMatchObject({
        podeCancelar: true,
        motivoCancelamento: null,
      });
      expect(
        new Date((resposta.body as { expiraEm: string }).expiraEm).getTime(),
      ).toBe(await prazo(pix.id));
    });

    it('5 pedidos simultâneos do mesmo cliente: exatamente 3 abertos, o resto 409 LIMITE_PEDIDOS_ABERTOS', async () => {
      // O carrinho fica igual entre as requisições (o alvo é o limite)
      jest
        .spyOn(
          CreateOrderService.prototype as unknown as {
            clearOrderedItems: () => Promise<void>;
          },
          'clearOrderedItems',
        )
        .mockResolvedValue(undefined);
      await addToCart('a', item('CANC'));
      const estoqueAntes = await stockOf('CANC');

      const respostas = await Promise.all(
        Array.from({ length: 5 }, () => createOrder('a')),
      );
      const status = respostas.map((r) => r.status).sort();

      expect(status).toEqual([201, 201, 201, 409, 409]);
      for (const r of respostas.filter((r) => r.status === 409)) {
        expect(r.body).toMatchObject({
          code: 'LIMITE_PEDIDOS_ABERTOS',
          message: expect.stringContaining('3 pedidos') as string,
        });
      }

      const abertos = await prisma.order.count({
        where: {
          usuarioId: users.a.id,
          status: { in: ['PENDING', 'WAITING_PAYMENT'] },
        },
      });
      expect(abertos).toBe(3);
      // Só os 3 pedidos criados baixaram estoque
      expect(await stockOf('CANC')).toBe(estoqueAntes - 3);
    });

    it('4º pedido sequencial → 409; a expiração de um vencido libera a vaga e devolve o estoque uma vez', async () => {
      const [p1] = [await novoPedido(), await novoPedido(), await novoPedido()];
      expect(await stockOf('CANC')).toBe(47);

      await addToCart('a', item('CANC'));
      const bloqueado = await createOrder('a').expect(409);
      expect((bloqueado.body as { code: string }).code).toBe(
        'LIMITE_PEDIDOS_ABERTOS',
      );
      expect(await stockOf('CANC')).toBe(47);

      // p1 vence (PENDING, sem link: sem carência)
      await vencer(p1.id, 1);

      const novo = (await createOrder('a').expect(201)).body as OrderRef;
      expect(novo.id).toBeGreaterThan(p1.id);

      const expirado = await pedidoDb(p1.id);
      expect(expirado.status).toBe('CANCELED');
      expect(expirado.motivoCancelamento).toBe('EXPIRACAO');
      expect(expirado.canceladoEm).toBeInstanceOf(Date);
      const ultimo = expirado.historico.at(-1)!;
      expect(ultimo).toMatchObject({
        status: 'CANCELED',
        usuario: 'Sistema (expiração automática)',
      });
      expect(ultimo.descricao).toMatch(
        /^Pedido expirado automaticamente: o prazo de pagamento por Pix \(2 horas\) terminou em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(horário de Brasília\)/,
      );
      expect(ultimo.createdAt.getTime()).toBe(expirado.canceladoEm!.getTime());
      // 3 vendas − 1 devolução + 1 venda nova
      expect(await stockOf('CANC')).toBe(47);
      expect(
        await movimentos(p1.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(1);
    });

    it('execuções simultâneas da expiração (duas instâncias): estoque volta exatamente uma vez', async () => {
      const pedido = await novoPedido();
      await gerarLink(pedido.id);
      await vencer(pedido.id);
      const estoque = await stockOf('CANC');

      // Duas instâncias ao mesmo tempo + expiração sob demanda do mesmo pedido
      const resultados = await Promise.all([
        expirar().runScheduled(),
        expirar().runScheduled(),
        expirar().expireIfOverdue(pedido.id),
        expirar().expireIfOverdue(pedido.id),
      ]);

      expect(
        resultados.filter((r) => r === 'EXPIRADO').length,
      ).toBeLessThanOrEqual(1);
      expect((await pedidoDb(pedido.id)).status).toBe('CANCELED');
      expect(await stockOf('CANC')).toBe(estoque + 1);
      expect(
        await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(1);
    });

    it('trava do PostgreSQL ocupada por outra instância: a execução agendada desiste sem processar', async () => {
      const pedido = await novoPedido();
      await vencer(pedido.id, 1);

      let liberar!: () => void;
      const segurando = new Promise<void>((resolve) => (liberar = resolve));
      let travada!: () => void;
      const travou = new Promise<void>((resolve) => (travada = resolve));

      // "Outra instância" segura a trava global numa transação aberta
      const outra = prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(74201::int, 1::int)::text`;
          travada();
          await segurando;
        },
        { timeout: 20000 },
      );

      await travou;
      await expect(expirar().runScheduled()).resolves.toBeNull();
      expect((await pedidoDb(pedido.id)).status).toBe('PENDING');

      liberar();
      await outra;

      // Livre: a próxima execução processa
      await expect(expirar().runScheduled()).resolves.toMatchObject({
        EXPIRADO: expect.any(Number) as number,
      });
      expect((await pedidoDb(pedido.id)).status).toBe('CANCELED');
    });

    it('dentro do prazo ou da carência do link: não expira', async () => {
      const pedido = await novoPedido();
      await gerarLink(pedido.id);

      // Prazo passou há 10 min, mas o link pode ter webhook atrasado (30 min)
      await vencer(pedido.id, 10);
      await expect(expirar().expireIfOverdue(pedido.id)).resolves.toBe(
        'NO_PRAZO',
      );
      expect((await pedidoDb(pedido.id)).status).toBe('WAITING_PAYMENT');
    });

    it('pedido PAID nunca expira, mesmo vencido', async () => {
      const pedido = await novoPedido();
      await gerarLink(pedido.id);
      infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));
      await confirmacao().verify(await aviso(pedido.id), 'webhook');
      await vencer(pedido.id, 60 * 48);
      const estoque = await stockOf('CANC');

      await expirar().runScheduled();
      await expect(expirar().expireIfOverdue(pedido.id)).resolves.toBe(
        'IGNORADO',
      );

      const db = await pedidoDb(pedido.id);
      expect(db.status).toBe('PAID');
      expect(db.motivoCancelamento).toBeNull();
      expect(await stockOf('CANC')).toBe(estoque);
      expect(
        await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(0);
    });

    it('aviso de pagamento pendente: conferido antes de expirar; pago → confirma e não expira', async () => {
      const pedido = await novoPedido();
      await gerarLink(pedido.id);
      // Webhook chegou com a InfinitePay fora do ar: aviso fica registrado
      infinitePay.paymentCheck.mockRejectedValueOnce(
        new ServiceUnavailableException(),
      );
      await expect(
        confirmacao().verify(await aviso(pedido.id), 'webhook'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      await vencer(pedido.id);

      // Na expiração a InfinitePay voltou e confirma o pagamento
      infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));
      await expect(expirar().expireIfOverdue(pedido.id)).resolves.toBe('PAGO');

      const db = await pedidoDb(pedido.id);
      expect(db.status).toBe('PAID');
      expect(
        await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(0);
    });

    it('InfinitePay indisponível: adia; depois de 24 h expira e gera alerta administrativo', async () => {
      const pedido = await novoPedido();
      await gerarLink(pedido.id);
      infinitePay.paymentCheck.mockRejectedValue(
        new ServiceUnavailableException(),
      );
      await confirmacao()
        .verify(await aviso(pedido.id), 'webhook')
        .catch(() => undefined);

      await vencer(pedido.id);
      await expect(expirar().expireIfOverdue(pedido.id)).resolves.toBe(
        'ADIADO',
      );
      expect((await pedidoDb(pedido.id)).status).toBe('WAITING_PAYMENT');

      // Vencido há mais de 30 min + 24 h
      await vencer(pedido.id, 31 + 24 * 60);
      await expect(expirar().expireIfOverdue(pedido.id)).resolves.toBe(
        'EXPIRADO',
      );

      const db = await pedidoDb(pedido.id);
      expect(db.status).toBe('CANCELED');
      expect(db.motivoCancelamento).toBe('EXPIRACAO');
      expect(db.historico.at(-1)!.descricao).toContain(
        'pedido expirado sem conseguir conferir',
      );
      expect(
        await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(1);

      const admin = await server()
        .get(`/orders/${pedido.id}`)
        .set('Authorization', tokenOf('admin'))
        .expect(200);
      expect(
        (admin.body as { motivosAtencaoPagamento: unknown })
          .motivosAtencaoPagamento,
      ).toEqual([
        expect.objectContaining({ codigo: 'EXPIRADO_SEM_CONFIRMACAO' }),
      ]);
    });

    it('expiração e confirmação de pagamento simultâneas: nunca pago E expirado; estoque bate', async () => {
      for (let rodada = 0; rodada < 6; rodada++) {
        const pedido = await novoPedido();
        await gerarLink(pedido.id);
        await vencer(pedido.id);
        const estoque = await stockOf('CANC');
        infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));

        const notice = await aviso(pedido.id, `tx-corrida-${rodada}`);
        await Promise.all([
          expirar().expireIfOverdue(pedido.id),
          confirmacao()
            .verify(notice, 'webhook')
            .catch(() => undefined),
        ]);
        // Um aviso pode ter ficado pendente: a rodada seguinte resolve
        await expirar().expireIfOverdue(pedido.id);

        const db = await pedidoDb(pedido.id);
        const devolucoes = await movimentos(
          pedido.codigo,
          StockMovementType.CANCELED_ORDER,
        );

        if (db.status === 'PAID') {
          // Pago primeiro: não expirou, estoque segue baixado
          expect(db.motivoCancelamento).toBeNull();
          expect(devolucoes).toBe(0);
          expect(await stockOf('CANC')).toBe(estoque);
        } else {
          // Expirou primeiro: pagamento posterior vira alerta, sem nova baixa
          expect(db.status).toBe('CANCELED');
          expect(db.motivoCancelamento).toBe('EXPIRACAO');
          expect(devolucoes).toBe(1);
          expect(await stockOf('CANC')).toBe(estoque + 1);
          expect(await movimentos(pedido.codigo, StockMovementType.SALE)).toBe(
            1,
          );
        }

        await arquivarAbertos();
      }
    });

    it('pagamento confirmado depois da expiração: continua cancelado, sem nova baixa, alerta ao admin e nada de "concluído" ao cliente', async () => {
      const pedido = await novoPedido();
      await gerarLink(pedido.id);
      await vencer(pedido.id);
      await expect(expirar().expireIfOverdue(pedido.id)).resolves.toBe(
        'EXPIRADO',
      );
      const estoque = await stockOf('CANC');

      infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));
      await expect(
        confirmacao().verify(await aviso(pedido.id), 'webhook'),
      ).resolves.toMatchObject({ resultado: 'PAGO_EM_PEDIDO_CANCELADO' });

      const db = await pedidoDb(pedido.id);
      expect(db.status).toBe('CANCELED');
      expect(db.pagamento!.status).toBe('PAID');
      expect(await stockOf('CANC')).toBe(estoque);
      expect(await movimentos(pedido.codigo, StockMovementType.SALE)).toBe(1);
      expect(
        await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
      ).toBe(1);
      expect(db.historico.at(-1)!.descricao).toContain('EXPIRADO');

      const admin = await server()
        .get(`/orders/${pedido.id}`)
        .set('Authorization', tokenOf('admin'))
        .expect(200);
      expect(
        (admin.body as { motivosAtencaoPagamento: unknown })
          .motivosAtencaoPagamento,
      ).toEqual([
        expect.objectContaining({ codigo: 'PAGO_EM_PEDIDO_EXPIRADO' }),
      ]);

      const cliente = await server()
        .get(`/orders/${pedido.id}`)
        .set('Authorization', tokenOf('a'))
        .expect(200);
      expect(cliente.body).toMatchObject({
        status: 'CANCELED',
        motivoCancelamento: 'EXPIRACAO',
        podeCancelar: false,
      });
      expect(cliente.body).not.toHaveProperty('motivosAtencaoPagamento');
      expect(
        JSON.stringify((cliente.body as { historico: unknown }).historico),
      ).not.toContain('ATENÇÃO');
    });

    it('link: pedido vencido → 409 e expira na hora; valid_until = prazo; cartão só cartão', async () => {
      const cartao = await novoPedido('a', 'CANC', 'CREDIT_CARD');
      await gerarLink(cartao.id);
      const db = await pedidoDb(cartao.id);
      expect(infinitePay.createLink).toHaveBeenCalledWith(
        expect.objectContaining({
          validUntil: db.expiraEm,
          metodo: 'CREDIT_CARD',
        }),
      );
      expect(db.pagamento!.linkValidoAte!.getTime()).toBe(
        db.expiraEm!.getTime(),
      );

      const pedido = await novoPedido();
      await vencer(pedido.id, 1);
      infinitePay.createLink.mockClear();
      const estoque = await stockOf('CANC');

      const erro = await gerarLink(pedido.id).catch((e: unknown) => e);
      expect((erro as { response: { code: string } }).response.code).toBe(
        'PRAZO_PAGAMENTO_ENCERRADO',
      );
      expect(infinitePay.createLink).not.toHaveBeenCalled();
      expect((await pedidoDb(pedido.id)).status).toBe('CANCELED');
      expect(await stockOf('CANC')).toBe(estoque + 1);

      // Nem reaproveita: o pedido cancelado continua sem link
      await expect(gerarLink(pedido.id)).rejects.toThrow(PEDIDO_SEM_PAGAMENTO);
    });

    it('link: menos de 5 minutos de prazo → nenhum link novo', async () => {
      const pedido = await novoPedido();
      await prisma.order.update({
        where: { id: pedido.id },
        data: { expiraEm: new Date(Date.now() + 4 * MIN) },
      });

      await expect(gerarLink(pedido.id)).rejects.toMatchObject({
        response: { code: 'PRAZO_PAGAMENTO_ENCERRADO' },
      });
      expect(infinitePay.createLink).not.toHaveBeenCalled();
      expect((await pedidoDb(pedido.id)).pagamento!.gatewayOrderNsu).toBeNull();
    });

    describe('cancelamento pelo cliente', () => {
      it('PENDING: cancela, devolve o estoque uma vez e registra autor, data e motivo', async () => {
        const pedido = await novoPedido();
        expect(await stockOf('CANC')).toBe(49);

        const resposta = await cancelarComoCliente(pedido.id).expect(200);
        expect(resposta.body).toMatchObject({
          status: 'CANCELED',
          motivoCancelamento: 'CLIENTE',
          podeCancelar: false,
        });
        expect(
          (
            resposta.body as { historico: { descricao: string }[] }
          ).historico.at(-1)!.descricao,
        ).toBe('Pedido cancelado por você.');

        const db = await pedidoDb(pedido.id);
        expect(db.canceladoEm).toBeInstanceOf(Date);
        expect(db.historico.at(-1)).toMatchObject({
          status: 'CANCELED',
          usuario: users.a.email,
        });
        expect(db.historico.at(-1)!.descricao).toContain(
          'cancelado pelo cliente',
        );
        expect(await stockOf('CANC')).toBe(50);
        const [devolucao] = await prisma.stockMovement.findMany({
          where: {
            referencia: pedido.codigo,
            tipo: StockMovementType.CANCELED_ORDER,
          },
        });
        expect(devolucao).toMatchObject({
          quantidade: 1,
          registradoPor: users.a.email,
        });

        // De novo → 409, sem segunda devolução
        const repetido = await cancelarComoCliente(pedido.id).expect(409);
        expect((repetido.body as { code: string }).code).toBe(
          'PEDIDO_JA_CANCELADO',
        );
        expect(await stockOf('CANC')).toBe(50);
      });

      it('WAITING_PAYMENT com link: cancela (o link emitido continua existindo na InfinitePay)', async () => {
        const pedido = await novoPedido();
        await gerarLink(pedido.id);

        await cancelarComoCliente(pedido.id).expect(200);

        const db = await pedidoDb(pedido.id);
        expect(db.status).toBe('CANCELED');
        expect(db.pagamento!.checkoutUrl).toBe(LINK);
        await expect(gerarLink(pedido.id)).rejects.toThrow(
          PEDIDO_SEM_PAGAMENTO,
        );
      });

      it('cancelamentos simultâneos do cliente: um aplica, o outro 409; estoque volta uma vez', async () => {
        const pedido = await novoPedido();

        const respostas = await Promise.all([
          cancelarComoCliente(pedido.id),
          cancelarComoCliente(pedido.id),
          cancelarComoCliente(pedido.id),
        ]);

        expect(respostas.map((r) => r.status).sort()).toEqual([200, 409, 409]);
        expect(await stockOf('CANC')).toBe(50);
        expect(
          await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
        ).toBe(1);
      });

      it('cliente, admin e expiração ao mesmo tempo: um só cancelamento e uma só devolução', async () => {
        const pedido = await novoPedido();
        await vencer(pedido.id, 1);

        await Promise.all([
          cancelarComoCliente(pedido.id),
          server()
            .patch(`/orders/${pedido.id}/status`)
            .set('Authorization', tokenOf('admin'))
            .send({ status: 'CANCELED', observacao: 'Simultâneo.' }),
          expirar().expireIfOverdue(pedido.id),
        ]);

        const db = await pedidoDb(pedido.id);
        expect(db.status).toBe('CANCELED');
        expect(
          db.historico.filter((h) => h.status === 'CANCELED'),
        ).toHaveLength(1);
        expect(await stockOf('CANC')).toBe(50);
        expect(
          await movimentos(pedido.codigo, StockMovementType.CANCELED_ORDER),
        ).toBe(1);
      });

      it('pedido de outro cliente → 404, nada muda', async () => {
        const pedido = await novoPedido('b');

        await cancelarComoCliente(pedido.id, 'a').expect(404);

        expect((await pedidoDb(pedido.id)).status).toBe('PENDING');
        expect(await stockOf('CANC')).toBe(49);
      });

      it('pedido PAID e etapas posteriores → 409, nada muda', async () => {
        const pedido = await novoPedido();
        await gerarLink(pedido.id);
        infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));
        await confirmacao().verify(await aviso(pedido.id), 'webhook');

        for (const status of ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']) {
          if (status !== 'PAID') {
            await server()
              .patch(`/orders/${pedido.id}/status`)
              .set('Authorization', tokenOf('admin'))
              .send({ status })
              .expect(200);
          }

          const resposta = await cancelarComoCliente(pedido.id).expect(409);
          expect((resposta.body as { code: string }).code).toBe(
            'PEDIDO_JA_PAGO',
          );
          expect((await pedidoDb(pedido.id)).status).toBe(status);
        }

        expect(await stockOf('CANC')).toBe(49);
      });

      it('pagamento confirmado na conferência do aviso: 409 e o pedido fica pago', async () => {
        const pedido = await novoPedido();
        await gerarLink(pedido.id);
        // Retorno do cliente com a InfinitePay fora: aviso pendente
        infinitePay.paymentCheck.mockRejectedValueOnce(
          new ServiceUnavailableException(),
        );
        await confirmacao()
          .verify(await aviso(pedido.id), 'retorno')
          .catch(() => undefined);

        // Ainda fora: não cancela enquanto não confere
        infinitePay.paymentCheck.mockRejectedValueOnce(
          new ServiceUnavailableException(),
        );
        const emVerificacao = await cancelarComoCliente(pedido.id).expect(409);
        expect((emVerificacao.body as { code: string }).code).toBe(
          'PAGAMENTO_EM_VERIFICACAO',
        );

        // Voltou e confirma: 409 pago
        infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));
        const jaPago = await cancelarComoCliente(pedido.id).expect(409);
        expect((jaPago.body as { code: string }).code).toBe('PEDIDO_JA_PAGO');

        expect((await pedidoDb(pedido.id)).status).toBe('PAID');
        expect(await stockOf('CANC')).toBe(49);
      });

      it('cancelamento do cliente e confirmação simultâneos: nunca pago E cancelado sem alerta; estoque bate', async () => {
        for (let rodada = 0; rodada < 6; rodada++) {
          const pedido = await novoPedido();
          await gerarLink(pedido.id);
          const estoque = await stockOf('CANC');
          infinitePay.paymentCheck.mockResolvedValue(pago(pedido.total));
          const notice = await aviso(pedido.id, `tx-cliente-${rodada}`);

          await Promise.all([
            cancelarComoCliente(pedido.id),
            confirmacao()
              .verify(notice, 'webhook')
              .catch(() => undefined),
          ]);

          const db = await pedidoDb(pedido.id);
          const devolucoes = await movimentos(
            pedido.codigo,
            StockMovementType.CANCELED_ORDER,
          );

          if (db.status === 'PAID') {
            expect(devolucoes).toBe(0);
            expect(await stockOf('CANC')).toBe(estoque);
          } else {
            expect(db.status).toBe('CANCELED');
            expect(devolucoes).toBe(1);
            expect(await stockOf('CANC')).toBe(estoque + 1);
            if (db.pagamento!.status === 'PAID') {
              // Pago depois do cancelamento: alerta, nunca nova baixa
              expect(
                db.historico.some((h) => h.descricao.startsWith('ATENÇÃO')),
              ).toBe(true);
            }
          }

          await arquivarAbertos();
        }
      });
    });

    it('índice único: o banco recusa uma segunda devolução do mesmo pedido e estoque', async () => {
      const pedido = await novoPedido();
      await cancelarComoCliente(pedido.id).expect(200);
      const [devolucao] = await prisma.stockMovement.findMany({
        where: {
          referencia: pedido.codigo,
          tipo: StockMovementType.CANCELED_ORDER,
        },
      });

      await expect(
        prisma.stockMovement.create({
          data: {
            stockId: devolucao.stockId,
            tipo: StockMovementType.CANCELED_ORDER,
            quantidade: 1,
            quantidadeAntes: 0,
            quantidadeDepois: 1,
            referencia: pedido.codigo,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });
  });
});
