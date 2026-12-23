import { OrderStatus, PaymentMethod } from '@prisma/client';

import {
  CARENCIA_WEBHOOK_MS,
  LIMITE_PEDIDOS_ABERTOS,
  deadlineOf,
  deferralLimit,
  describeWindow,
  expirationMoment,
  formatBrasilia,
  isOpenOrder,
  paymentDeadline,
} from './order-payment-deadline';

const CRIADO = new Date('2026-12-20T13:00:00.000Z'); // 10:00 em Brasília
const H = 60 * 60 * 1000;

const pedido = (
  overrides: Partial<Parameters<typeof expirationMoment>[0]> = {},
  pagamento: Partial<
    NonNullable<Parameters<typeof expirationMoment>[0]['pagamento']>
  > = {},
) => ({
  expiraEm: new Date(CRIADO.getTime() + 2 * H),
  createdAt: CRIADO,
  pagamento: {
    metodo: PaymentMethod.PIX,
    gatewayOrderNsu: null,
    linkValidoAte: null,
    ...pagamento,
  },
  ...overrides,
});

describe('Prazo de pagamento (decisão comercial)', () => {
  it('Pix 2 horas e cartão 24 horas, contados da criação', () => {
    expect(paymentDeadline(PaymentMethod.PIX, CRIADO).toISOString()).toBe(
      '2026-12-20T15:00:00.000Z',
    );
    expect(
      paymentDeadline(PaymentMethod.CREDIT_CARD, CRIADO).toISOString(),
    ).toBe('2026-12-21T13:00:00.000Z');
  });

  it('formas antigas (fora do checkout online) seguem o prazo do Pix', () => {
    expect(paymentDeadline(PaymentMethod.BOLETO, CRIADO).getTime()).toBe(
      CRIADO.getTime() + 2 * H,
    );
  });

  it('limite de 3 pedidos abertos; abertos = PENDING e WAITING_PAYMENT', () => {
    expect(LIMITE_PEDIDOS_ABERTOS).toBe(3);
    expect(isOpenOrder(OrderStatus.PENDING)).toBe(true);
    expect(isOpenOrder(OrderStatus.WAITING_PAYMENT)).toBe(true);
    for (const status of [
      OrderStatus.PAID,
      OrderStatus.PROCESSING,
      OrderStatus.SHIPPED,
      OrderStatus.DELIVERED,
      OrderStatus.CANCELED,
      OrderStatus.REFUNDED,
    ]) {
      expect(isOpenOrder(status)).toBe(false);
    }
  });

  it('pedido sem expiraEm gravado: prazo conta da criação', () => {
    expect(deadlineOf(pedido({ expiraEm: null })).toISOString()).toBe(
      '2026-12-20T15:00:00.000Z',
    );
    expect(
      deadlineOf(
        pedido({ expiraEm: null }, { metodo: PaymentMethod.CREDIT_CARD }),
      ).toISOString(),
    ).toBe('2026-12-21T13:00:00.000Z');
  });

  describe('momento da expiração', () => {
    it('sem link (PENDING): no próprio prazo', () => {
      expect(expirationMoment(pedido()).toISOString()).toBe(
        '2026-12-20T15:00:00.000Z',
      );
    });

    it('com link possivelmente emitido: prazo + 30 minutos de carência', () => {
      const comLink = pedido(
        {},
        {
          gatewayOrderNsu: 'nsu',
          linkValidoAte: new Date('2026-12-20T15:00:00.000Z'),
        },
      );

      expect(CARENCIA_WEBHOOK_MS).toBe(30 * 60 * 1000);
      expect(expirationMoment(comLink).toISOString()).toBe(
        '2026-12-20T15:30:00.000Z',
      );
    });

    it('order_nsu reservado sem linkValidoAte (link antigo): carência sobre o prazo', () => {
      expect(
        expirationMoment(pedido({}, { gatewayOrderNsu: 'nsu' })).toISOString(),
      ).toBe('2026-12-20T15:30:00.000Z');
    });

    it('adiamento por InfinitePay indisponível: no máximo 24 h além do vencimento', () => {
      expect(deferralLimit(pedido()).toISOString()).toBe(
        '2026-12-21T15:00:00.000Z',
      );
    });
  });

  it('textos: data em Brasília e janela legível', () => {
    expect(formatBrasilia(new Date('2026-12-20T15:00:00.000Z'))).toBe(
      '20/12/2026 12:00',
    );
    expect(describeWindow(PaymentMethod.PIX)).toBe('2 horas');
    expect(describeWindow(PaymentMethod.CREDIT_CARD)).toBe('24 horas');
  });
});
