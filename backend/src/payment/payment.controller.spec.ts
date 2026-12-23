import {
  ConflictException,
  INestApplication,
  NotFoundException,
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
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';

import { InfinitePayWebhookController } from './infinitepay-webhook.controller';
import { PaymentController } from './payment.controller';
import { ConfirmPaymentService } from './services/confirm-payment.service';
import { CreateCheckoutService } from './services/create-checkout.service';
import { VerifyOrderPaymentService } from './services/verify-order-payment.service';

process.env.JWT_SECRET = 'segredo-de-teste';

const USER = {
  id: 10,
  email: 'cliente@teste.local',
  perfil: PerfilUsuario.CUSTOMER,
};
const OTHER = {
  id: 11,
  email: 'outro@teste.local',
  perfil: PerfilUsuario.CUSTOMER,
};

const NSU = '7d1c4a3e-1111-4c8a-9a39-000000000001';
const TX = 'b1f0e8d2-2222-4c8a-9a39-000000000002';

describe('Pagamento (HTTP)', () => {
  let app: INestApplication<App>;
  let token: string;
  let otherToken: string;
  const checkout = jest.fn();
  const verifyOrder = jest.fn();
  const verify = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [PaymentController, InfinitePayWebhookController],
      providers: [
        JwtStrategy,
        { provide: CreateCheckoutService, useValue: { execute: checkout } },
        {
          provide: VerifyOrderPaymentService,
          useValue: { execute: verifyOrder },
        },
        { provide: ConfirmPaymentService, useValue: { verify } },
        {
          provide: UsersService,
          useValue: {
            findById: (id: number) => {
              const user = [USER, OTHER].find((u) => u.id === id);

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

    const sign = (u: typeof USER) =>
      `Bearer ${moduleRef
        .get(JwtService)
        .sign({ sub: u.id, email: u.email, perfil: u.perfil, tv: 0 })}`;
    token = sign(USER);
    otherToken = sign(OTHER);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    checkout.mockReset();
    checkout.mockResolvedValue({
      checkoutUrl: 'https://checkout.infinitepay.io/x',
      reaproveitado: false,
    });
    verifyOrder.mockReset();
    verifyOrder.mockResolvedValue({
      resultado: 'CONFIRMADO',
      pedido: { id: 5 },
    });
    verify.mockReset();
    verify.mockResolvedValue({ resultado: 'CONFIRMADO', orderId: 5 });
  });

  const server = () => request(app.getHttpServer());

  describe('POST /orders/:id/pagamento/checkout', () => {
    it('sem token → 401', async () => {
      await server().post('/orders/5/pagamento/checkout').expect(401);
      expect(checkout).not.toHaveBeenCalled();
    });

    it('dono vem do token; devolve só a URL', async () => {
      const response = await server()
        .post('/orders/5/pagamento/checkout')
        .set('Authorization', token)
        .send({ total: 0.01, valor: 1, usuarioId: 99 })
        .expect(200);

      expect(response.body).toEqual({
        checkoutUrl: 'https://checkout.infinitepay.io/x',
        reaproveitado: false,
      });
      expect(checkout).toHaveBeenCalledWith(
        expect.objectContaining({ id: USER.id }),
        5,
      );
    });

    it('pedido de outro cliente → 404 (escopo no service)', async () => {
      checkout.mockRejectedValue(
        new NotFoundException('Pedido não encontrado.'),
      );

      await server()
        .post('/orders/5/pagamento/checkout')
        .set('Authorization', otherToken)
        .expect(404);
      expect(checkout).toHaveBeenCalledWith(
        expect.objectContaining({ id: OTHER.id }),
        5,
      );
    });

    it('integração não configurada → 503 com mensagem genérica', async () => {
      checkout.mockRejectedValue(
        new ServiceUnavailableException(
          'O pagamento online está indisponível no momento. Tente novamente em instantes.',
        ),
      );

      const response = await server()
        .post('/orders/5/pagamento/checkout')
        .set('Authorization', token)
        .expect(503);

      expect(JSON.stringify(response.body)).not.toMatch(/INFINITEPAY_|handle/i);
    });

    it('id inválido → 400', async () => {
      await server()
        .post('/orders/abc/pagamento/checkout')
        .set('Authorization', token)
        .expect(400);
    });
  });

  describe('POST /orders/:id/pagamento/verificar', () => {
    const VALID = { order_nsu: NSU, transaction_nsu: TX, slug: 'abc123' };

    it('sem token → 401', async () => {
      await server()
        .post('/orders/5/pagamento/verificar')
        .send(VALID)
        .expect(401);
    });

    it('repassa só os identificadores do retorno', async () => {
      await server()
        .post('/orders/5/pagamento/verificar')
        .set('Authorization', token)
        .send(VALID)
        .expect(200);

      expect(verifyOrder).toHaveBeenCalledWith(
        expect.objectContaining({ id: USER.id }),
        5,
        VALID,
      );
    });

    it.each([
      ['paid=true do navegador', { ...VALID, paid: true }],
      ['capture_method do navegador', { ...VALID, capture_method: 'pix' }],
      ['receipt_url do navegador', { ...VALID, receipt_url: 'https://x' }],
      ['sem transaction_nsu', { order_nsu: NSU, slug: 'abc' }],
      ['sem slug', { order_nsu: NSU, transaction_nsu: TX }],
      ['slug com espaço', { ...VALID, slug: 'a b' }],
      ['transaction_nsu numérico', { ...VALID, transaction_nsu: 123 }],
    ])('%s → 400', async (_, body) => {
      await server()
        .post('/orders/5/pagamento/verificar')
        .set('Authorization', token)
        .send(body)
        .expect(400);
      expect(verifyOrder).not.toHaveBeenCalled();
    });

    it('sem pagamento online iniciado → 409', async () => {
      verifyOrder.mockRejectedValue(new ConflictException());

      await server()
        .post('/orders/5/pagamento/verificar')
        .set('Authorization', token)
        .send(VALID)
        .expect(409);
    });
  });

  describe('POST /payments/infinitepay/webhook (público)', () => {
    const PAYLOAD = {
      invoice_slug: 'abc123',
      amount: 1000,
      paid_amount: 1010,
      installments: 1,
      capture_method: 'credit_card',
      transaction_nsu: TX,
      order_nsu: NSU,
      receipt_url: 'https://comprovante.example/123',
      items: [{ quantity: 1, price: 1000, description: 'x' }],
      campo_nao_documentado: 'aceito e ignorado',
    };

    it('sem token: aceita o payload documentado e usa só os identificadores', async () => {
      const response = await server()
        .post('/payments/infinitepay/webhook')
        .send(PAYLOAD)
        .expect(200);

      // O corpo não revela o resultado da verificação
      expect(response.body).toEqual({ recebido: true });
      expect(verify).toHaveBeenCalledWith(
        {
          orderNsu: NSU,
          transactionNsu: TX,
          slug: 'abc123',
          receiptUrl: 'https://comprovante.example/123',
        },
        'webhook',
      );
    });

    it('evento "paid" não confirmado pelo payment_check → 200 sem revelar nada', async () => {
      verify.mockResolvedValue({ resultado: 'NAO_CONFIRMADO', orderId: 5 });

      const response = await server()
        .post('/payments/infinitepay/webhook')
        .send({ ...PAYLOAD, paid: true, status: 'paid' })
        .expect(200);

      expect(response.body).toEqual({ recebido: true });
    });

    it('pedido desconhecido (webhook falso) → 400', async () => {
      verify.mockRejectedValue(
        new NotFoundException('Pagamento não encontrado.'),
      );

      const response = await server()
        .post('/payments/infinitepay/webhook')
        .send(PAYLOAD)
        .expect(400);

      expect(JSON.stringify(response.body)).not.toContain('Pagamento');
    });

    it('InfinitePay indisponível → 503 (a InfinitePay reenvia)', async () => {
      verify.mockRejectedValue(new ServiceUnavailableException());

      await server()
        .post('/payments/infinitepay/webhook')
        .send(PAYLOAD)
        .expect(503);
    });

    it.each([
      ['corpo vazio', {}],
      ['array', [PAYLOAD]],
    ])('%s → repassa vazio (o service responde 400)', async (_, body) => {
      verify.mockImplementation(() => Promise.reject(new NotFoundException()));

      await server()
        .post('/payments/infinitepay/webhook')
        .send(body)
        .expect(400);
      expect(verify).toHaveBeenCalledWith(
        expect.objectContaining({ orderNsu: undefined }),
        'webhook',
      );
    });
  });
});

describe('VerifyOrderPaymentService', () => {
  const ORDER_ROW = { pagamento: { gatewayOrderNsu: NSU } };

  function setup(owned: object | null = ORDER_ROW) {
    const prisma = {
      order: {
        findFirst: jest.fn().mockResolvedValue(owned),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 5,
          status: 'PAID',
          historico: [],
          itens: [],
          acompanhamento: [],
          pagamento: null,
          usuario: null,
        }),
      },
    };
    const confirm = {
      verify: jest
        .fn()
        .mockResolvedValue({ resultado: 'CONFIRMADO', orderId: 5 }),
    };
    const service = new VerifyOrderPaymentService(
      prisma as unknown as PrismaService,
      confirm as unknown as ConfirmPaymentService,
    );

    return { prisma, confirm, service };
  }

  it('usa o order_nsu GRAVADO no pedido do próprio cliente', async () => {
    const { prisma, confirm, service } = setup();

    const result = await service.execute({ id: 10 }, 5, {
      transaction_nsu: TX,
      slug: 'abc123',
    });

    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5, usuarioId: 10 } }),
    );
    expect(confirm.verify).toHaveBeenCalledWith(
      { orderNsu: NSU, transactionNsu: TX, slug: 'abc123' },
      'retorno',
    );
    expect(result.resultado).toBe('CONFIRMADO');
    expect(result.pedido).toMatchObject({ id: 5 });
    // Visão do cliente: sem dados internos
    expect(result.pedido).not.toHaveProperty('acoes');
  });

  it('pedido de outro cliente → 404', async () => {
    const { confirm, service } = setup(null);

    await expect(
      service.execute({ id: 11 }, 5, { transaction_nsu: TX, slug: 'abc' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(confirm.verify).not.toHaveBeenCalled();
  });

  it('order_nsu do navegador diferente do pedido → 400', async () => {
    const { confirm, service } = setup();

    await expect(
      service.execute({ id: 10 }, 5, {
        order_nsu: 'outro-nsu',
        transaction_nsu: TX,
        slug: 'abc',
      }),
    ).rejects.toThrow('não são deste pedido');
    expect(confirm.verify).not.toHaveBeenCalled();
  });

  it('pedido sem checkout iniciado → 409', async () => {
    const { service } = setup({ pagamento: { gatewayOrderNsu: null } });

    await expect(
      service.execute({ id: 10 }, 5, { transaction_nsu: TX, slug: 'abc' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
