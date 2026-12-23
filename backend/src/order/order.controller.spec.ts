import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { UsersService } from '../users/users.service';

import { OrderController } from './order.controller';
import { CancelOrderService } from './services/cancel-order.service';
import { CorrectTrackingEventService } from './services/correct-tracking-event.service';
import { CreateOrderService } from './services/create-order.service';
import { FindOrderService } from './services/find-order.service';
import { RegisterTrackingEventService } from './services/register-tracking-event.service';
import { UpdateCarrierTrackingService } from './services/update-carrier-tracking.service';
import { UpdateOrderStatusService } from './services/update-order-status.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

const USER = {
  id: 10,
  email: 'cliente@teste.local',
  perfil: PerfilUsuario.CUSTOMER,
};

const ADMIN = {
  id: 20,
  email: 'admin@teste.local',
  perfil: PerfilUsuario.ADMIN,
};

/** Camada HTTP: autenticação e DTO (o fluxo real está no spec com banco). */
describe('POST /orders (HTTP)', () => {
  let app: INestApplication<App>;
  let token: string;
  let adminToken: string;
  const execute = jest.fn();
  const registerTracking = jest.fn();
  const correctTracking = jest.fn();
  const updateStatus = jest.fn();
  const updateCarrier = jest.fn();
  const list = jest.fn();
  const findOne = jest.fn();
  const cancel = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [OrderController],
      providers: [
        JwtStrategy,
        { provide: CreateOrderService, useValue: { execute } },
        { provide: FindOrderService, useValue: { list, findOne } },
        {
          provide: RegisterTrackingEventService,
          useValue: { execute: registerTracking },
        },
        {
          provide: CorrectTrackingEventService,
          useValue: { execute: correctTracking },
        },
        {
          provide: UpdateOrderStatusService,
          useValue: { execute: updateStatus },
        },
        {
          provide: UpdateCarrierTrackingService,
          useValue: { execute: updateCarrier },
        },
        { provide: CancelOrderService, useValue: { execute: cancel } },
        {
          provide: UsersService,
          useValue: {
            // Usuário do token: ativo e com a versão de sessão do token (tv: 0)
            findById: (id: number) => {
              const user = [USER, ADMIN].find((u) => u.id === id);

              return Promise.resolve(
                user ? { ...user, ativo: true, tokenVersion: 0 } : null,
              );
            },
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
    adminToken = `Bearer ${moduleRef.get(JwtService).sign({
      sub: ADMIN.id,
      email: ADMIN.email,
      perfil: ADMIN.perfil,
      tv: 0,
    })}`;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    execute.mockReset();
    execute.mockResolvedValue({ codigo: 'PZM-20261002-AAAA' });
    list.mockReset();
    list.mockResolvedValue({ items: [], total: 0 });
    findOne.mockReset();
    findOne.mockResolvedValue({ id: 5 });
    registerTracking.mockReset();
    registerTracking.mockResolvedValue({ id: 5 });
    correctTracking.mockReset();
    correctTracking.mockResolvedValue({ id: 5 });
    updateStatus.mockReset();
    updateStatus.mockResolvedValue({ id: 5 });
    updateCarrier.mockReset();
    updateCarrier.mockResolvedValue({ id: 5 });
    cancel.mockReset();
    cancel.mockResolvedValue({ id: 5, status: 'CANCELED' });
  });

  const post = (body: object, auth = token) =>
    request(app.getHttpServer())
      .post('/orders')
      .set('Authorization', auth)
      .send(body);

  const VALID = { enderecoId: 1, metodoPagamento: 'PIX' };

  it('sem token → 401', async () => {
    await request(app.getHttpServer()).post('/orders').send(VALID).expect(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it('token inválido → 401', async () => {
    await post(VALID, 'Bearer invalido').expect(401);
  });

  it('usuário vem do token e o body validado chega ao service', async () => {
    await post({ ...VALID, observacao: '  Entregar à tarde ' }).expect(201);

    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ id: 10, email: USER.email }),
      { enderecoId: 1, metodoPagamento: 'PIX', observacao: 'Entregar à tarde' },
    );
  });

  it('cartão de crédito é aceito (Checkout Integrado InfinitePay)', async () => {
    await post({ ...VALID, metodoPagamento: 'CREDIT_CARD' }).expect(201);

    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ id: USER.id }),
      expect.objectContaining({ metodoPagamento: 'CREDIT_CARD' }),
    );
  });

  it('totalEsperado (trava de confirmação) chega ao service', async () => {
    await post({ ...VALID, totalEsperado: 184.99 }).expect(201);

    expect(execute).toHaveBeenCalledWith(expect.objectContaining({ id: 10 }), {
      enderecoId: 1,
      metodoPagamento: 'PIX',
      totalEsperado: 184.99,
    });
  });

  it.each([
    ['totalEsperado texto', { ...VALID, totalEsperado: 'abc' }],
    ['totalEsperado negativo', { ...VALID, totalEsperado: -1 }],
    ['totalEsperado com 3 casas', { ...VALID, totalEsperado: 10.123 }],
  ])('%s → 400', async (_caso, body) => {
    await post(body).expect(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['sem endereço', { metodoPagamento: 'PIX' }],
    ['sem forma de pagamento', { enderecoId: 1 }],
    ['forma de pagamento inválida', { ...VALID, metodoPagamento: 'BITCOIN' }],
    // E7.7: somente Pix e cartão de crédito (Checkout Integrado InfinitePay)
    ['boleto', { ...VALID, metodoPagamento: 'BOLETO' }],
    ['dinheiro', { ...VALID, metodoPagamento: 'CASH' }],
    ['cartão de débito', { ...VALID, metodoPagamento: 'DEBIT_CARD' }],
    ['enderecoId texto', { ...VALID, enderecoId: 'abc' }],
    ['observação longa', { ...VALID, observacao: 'A'.repeat(501) }],
  ])('%s → 400', async (_caso, body) => {
    await post(body).expect(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['subtotal', { subtotal: 1 }],
    ['total', { total: 1 }],
    ['frete', { frete: 0 }],
    ['desconto', { desconto: 100 }],
    ['itens', { itens: [{ precoUnitario: 1 }] }],
    ['usuarioId', { usuarioId: 99 }],
    ['status', { status: 'PAID' }],
  ])('não aceita %s enviado pelo cliente (400)', async (_campo, extra) => {
    await post({ ...VALID, ...extra }).expect(400);
    expect(execute).not.toHaveBeenCalled();
  });

  describe('GET /orders e /orders/:id (HTTP)', () => {
    it.each(['/orders', '/orders/5'])('%s sem token → 401', async (url) => {
      await request(app.getHttpServer()).get(url).expect(401);
      expect(list).not.toHaveBeenCalled();
      expect(findOne).not.toHaveBeenCalled();
    });

    it('lista com o usuário do token', async () => {
      await request(app.getHttpServer())
        .get('/orders')
        .set('Authorization', token)
        .expect(200);

      expect(list).toHaveBeenCalledWith(
        expect.objectContaining({ id: 10, perfil: 'CUSTOMER' }),
        {},
      );
    });

    it.each(['usuarioId=99', 'cliente=99', 'perfil=ADMIN'])(
      'query não define o dono (%s → 400)',
      async (query) => {
        await request(app.getHttpServer())
          .get(`/orders?${query}`)
          .set('Authorization', token)
          .expect(400);

        expect(list).not.toHaveBeenCalled();
      },
    );

    it('filtros e paginação convertidos e repassados', async () => {
      await request(app.getHttpServer())
        .get(
          '/orders?pagina=2&porPagina=10&status=PENDING&etapa=COMPRA_CONFIRMADA&busca=%20PZM%20',
        )
        .set('Authorization', token)
        .expect(200);

      expect(list).toHaveBeenCalledWith(expect.objectContaining({ id: 10 }), {
        pagina: 2,
        porPagina: 10,
        status: 'PENDING',
        etapa: 'COMPRA_CONFIRMADA',
        busca: 'PZM',
      });
    });

    it.each([
      ['pagina=0'],
      ['pagina=abc'],
      ['porPagina=101'],
      ['porPagina=0'],
      ['status=QUALQUER'],
      ['etapa=QUALQUER'],
      [`busca=${'x'.repeat(101)}`],
    ])('query inválida (%s) → 400', async (query) => {
      await request(app.getHttpServer())
        .get(`/orders?${query}`)
        .set('Authorization', token)
        .expect(400);

      expect(list).not.toHaveBeenCalled();
    });

    it('consulta por id numérico com o usuário do token', async () => {
      await request(app.getHttpServer())
        .get('/orders/5')
        .set('Authorization', token)
        .expect(200);

      expect(findOne).toHaveBeenCalledWith(
        expect.objectContaining({ id: 10 }),
        5,
      );
    });

    it('id não numérico → 400', async () => {
      await request(app.getHttpServer())
        .get('/orders/abc')
        .set('Authorization', token)
        .expect(400);
      expect(findOne).not.toHaveBeenCalled();
    });
  });

  describe('acompanhamento (ADMIN)', () => {
    const registrar = (body: object, auth = adminToken, id = '5') =>
      request(app.getHttpServer())
        .post(`/orders/${id}/acompanhamento/eventos`)
        .set('Authorization', auth)
        .send(body);

    const corrigir = (body: object, auth = adminToken) =>
      request(app.getHttpServer())
        .patch('/orders/5/acompanhamento/eventos/ultimo')
        .set('Authorization', auth)
        .send(body);

    it('sem token → 401', async () => {
      await request(app.getHttpServer())
        .post('/orders/5/acompanhamento/eventos')
        .send({ evento: 'EM_PRODUCAO' })
        .expect(401);
      expect(registerTracking).not.toHaveBeenCalled();
    });

    it('CUSTOMER não registra nem corrige (403)', async () => {
      await registrar({ evento: 'EM_PRODUCAO' }, token).expect(403);
      await corrigir({ observacao: 'x' }, token).expect(403);
      expect(registerTracking).not.toHaveBeenCalled();
      expect(correctTracking).not.toHaveBeenCalled();
    });

    it('ADMIN registra: admin do token, id e body validado chegam ao service', async () => {
      await registrar({
        evento: 'EM_PRODUCAO',
        observacao: '  Fornecedor iniciou a produção.  ',
      }).expect(201);

      expect(registerTracking).toHaveBeenCalledWith(
        expect.objectContaining({ id: 20, email: ADMIN.email }),
        5,
        { evento: 'EM_PRODUCAO', observacao: 'Fornecedor iniciou a produção.' },
      );
    });

    it.each([
      ['etapa fora do catálogo', { evento: 'PERDIDO' }],
      ['sem etapa', { observacao: 'x' }],
      [
        'observação longa',
        { evento: 'EM_PRODUCAO', observacao: 'A'.repeat(501) },
      ],
      ['campo extra', { evento: 'EM_PRODUCAO', status: 'DELIVERED' }],
    ])('%s → 400', async (_caso, body) => {
      await registrar(body).expect(400);
      expect(registerTracking).not.toHaveBeenCalled();
    });

    it('id não numérico → 400', async () => {
      await registrar({ evento: 'EM_PRODUCAO' }, adminToken, 'abc').expect(400);
      expect(registerTracking).not.toHaveBeenCalled();
    });

    it('ADMIN corrige a observação do último evento (texto ou null)', async () => {
      await corrigir({ observacao: ' Texto corrigido ' }).expect(200);
      expect(correctTracking).toHaveBeenLastCalledWith(5, {
        observacao: 'Texto corrigido',
      });

      await corrigir({ observacao: null }).expect(200);
      expect(correctTracking).toHaveBeenLastCalledWith(5, { observacao: null });
    });

    it.each([
      ['sem o campo observacao', {}],
      [
        'tentativa de trocar a etapa',
        { observacao: 'x', evento: 'VALIDACAO_FORNECEDOR' },
      ],
      ['observação longa', { observacao: 'A'.repeat(501) }],
    ])('correção %s → 400', async (_caso, body) => {
      await corrigir(body).expect(400);
      expect(correctTracking).not.toHaveBeenCalled();
    });
  });

  describe('status interno e rastreio da transportadora (ADMIN)', () => {
    const patch = (url: string, body: object, auth = adminToken) =>
      request(app.getHttpServer())
        .patch(url)
        .set('Authorization', auth)
        .send(body);

    it('sem token → 401', async () => {
      await request(app.getHttpServer())
        .patch('/orders/5/status')
        .send({ status: 'PAID' })
        .expect(401);
      await request(app.getHttpServer())
        .patch('/orders/5/rastreio')
        .send({ transportadora: 'Correios' })
        .expect(401);
    });

    it('CUSTOMER não altera status nem rastreio (403)', async () => {
      await patch('/orders/5/status', { status: 'PAID' }, token).expect(403);
      await patch('/orders/5/rastreio', { transportadora: 'X' }, token).expect(
        403,
      );
      expect(updateStatus).not.toHaveBeenCalled();
      expect(updateCarrier).not.toHaveBeenCalled();
    });

    it('ADMIN altera status: admin do token, id e body validado chegam ao service', async () => {
      await patch('/orders/5/status', {
        status: 'PAID',
        observacao: ' Pix conferido ',
      }).expect(200);

      expect(updateStatus).toHaveBeenCalledWith(
        expect.objectContaining({ id: 20, email: ADMIN.email }),
        5,
        { status: 'PAID', observacao: 'Pix conferido' },
      );
    });

    it.each([
      ['status inexistente', { status: 'ENVIADO' }],
      ['sem status', { observacao: 'x' }],
      ['campo extra', { status: 'PAID', pagamento: 'PAID' }],
    ])('status: %s → 400', async (_caso, body) => {
      await patch('/orders/5/status', body).expect(400);
      expect(updateStatus).not.toHaveBeenCalled();
    });

    it('ADMIN atualiza rastreio (texto, null e data AAAA-MM-DD)', async () => {
      await patch('/orders/5/rastreio', {
        transportadora: ' Correios ',
        codigoRastreio: 'AA123456789BR',
        previsaoEntrega: '2026-10-15',
      }).expect(200);
      expect(updateCarrier).toHaveBeenLastCalledWith(5, {
        transportadora: 'Correios',
        codigoRastreio: 'AA123456789BR',
        previsaoEntrega: '2026-10-15',
      });

      await patch('/orders/5/rastreio', { codigoRastreio: null }).expect(200);
      expect(updateCarrier).toHaveBeenLastCalledWith(5, {
        codigoRastreio: null,
      });
    });

    it.each([
      ['data em outro formato', { previsaoEntrega: '15/10/2026' }],
      ['código longo', { codigoRastreio: 'A'.repeat(101) }],
      ['campo extra', { status: 'SHIPPED' }],
    ])('rastreio: %s → 400', async (_caso, body) => {
      await patch('/orders/5/rastreio', body).expect(400);
      expect(updateCarrier).not.toHaveBeenCalled();
    });
  });

  describe('cancelamento pelo cliente', () => {
    it('sem token → 401', async () => {
      await request(app.getHttpServer())
        .post('/orders/5/cancelamento')
        .expect(401);
      expect(cancel).not.toHaveBeenCalled();
    });

    it('o dono vem do token (nunca do body) e responde 200 com o pedido', async () => {
      const res = await request(app.getHttpServer())
        .post('/orders/5/cancelamento')
        .set('Authorization', token)
        .send({ usuarioId: ADMIN.id })
        .expect(200);

      expect(res.body).toEqual({ id: 5, status: 'CANCELED' });
      expect(cancel).toHaveBeenCalledWith(
        expect.objectContaining({ id: USER.id, email: USER.email }),
        5,
      );
    });

    it('id inválido → 400', async () => {
      await request(app.getHttpServer())
        .post('/orders/abc/cancelamento')
        .set('Authorization', token)
        .expect(400);
      expect(cancel).not.toHaveBeenCalled();
    });
  });
});
