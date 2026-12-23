import { OrderStatus, TrackingEvent } from '@prisma/client';

import {
  ORDER_STATUS_TRANSITIONS,
  PAYMENT_CONFIRMATION_ONLY_STATUSES,
  allowedAdminStatusTransitions,
  allowedStatusTransitions,
  canAdminChangeStatus,
  canChangeStatus,
} from './order-status.rules';
import { resolveTracking, trackingClosedReason } from './order-tracking';

const ALL = Object.values(OrderStatus);

describe('máquina de estados do status interno', () => {
  it('transições aprovadas (e somente elas)', () => {
    expect(ORDER_STATUS_TRANSITIONS).toEqual({
      PENDING: ['WAITING_PAYMENT', 'PAID', 'CANCELED'],
      WAITING_PAYMENT: ['PAID', 'CANCELED'],
      PAID: ['PROCESSING'],
      PROCESSING: ['SHIPPED'],
      SHIPPED: ['DELIVERED'],
      DELIVERED: [],
      CANCELED: [],
      REFUNDED: [],
    });
  });

  it.each([
    ['PENDING', 'WAITING_PAYMENT'],
    ['PENDING', 'PAID'],
    ['WAITING_PAYMENT', 'PAID'],
    ['PAID', 'PROCESSING'],
    ['PROCESSING', 'SHIPPED'],
    ['SHIPPED', 'DELIVERED'],
    ['PENDING', 'CANCELED'],
    ['WAITING_PAYMENT', 'CANCELED'],
  ] as const)('%s → %s permitido', (from, to) => {
    expect(canChangeStatus(from, to)).toBe(true);
  });

  it('nenhum retrocesso, salto extra, repetição, reembolso ou cancelamento depois de pago', () => {
    const permitidas = new Set(
      ALL.flatMap((from) =>
        allowedStatusTransitions(from).map((to) => `${from}>${to}`),
      ),
    );

    for (const from of ALL) {
      expect(canChangeStatus(from, from)).toBe(false);
      expect(canChangeStatus(from, OrderStatus.REFUNDED)).toBe(false);
    }

    // Cancelamento só antes do pagamento
    for (const from of [
      'PAID',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
      'CANCELED',
      'REFUNDED',
    ] as const) {
      expect(canChangeStatus(from, OrderStatus.CANCELED)).toBe(false);
    }

    expect(canChangeStatus('PAID', 'PENDING')).toBe(false);
    expect(canChangeStatus('PENDING', 'PROCESSING')).toBe(false);
    expect(canChangeStatus('WAITING_PAYMENT', 'SHIPPED')).toBe(false);
    expect(canChangeStatus('DELIVERED', 'SHIPPED')).toBe(false);
    expect(permitidas.size).toBe(8);
  });
});

describe('transições do ADMIN (sem marcar pagamento manualmente)', () => {
  it('"Pago" só pela confirmação do pagamento', () => {
    expect(PAYMENT_CONFIRMATION_ONLY_STATUSES).toEqual(['PAID']);

    for (const from of ALL) {
      expect(canAdminChangeStatus(from, OrderStatus.PAID)).toBe(false);
      expect(allowedAdminStatusTransitions(from)).not.toContain('PAID');
    }
  });

  it('opções do ADMIN = máquina completa menos "Pago"', () => {
    expect(allowedAdminStatusTransitions('PENDING')).toEqual([
      'WAITING_PAYMENT',
      'CANCELED',
    ]);
    expect(allowedAdminStatusTransitions('WAITING_PAYMENT')).toEqual([
      'CANCELED',
    ]);
    expect(allowedAdminStatusTransitions('PAID')).toEqual(['PROCESSING']);
    expect(allowedAdminStatusTransitions('PROCESSING')).toEqual(['SHIPPED']);
    expect(allowedAdminStatusTransitions('SHIPPED')).toEqual(['DELIVERED']);
    expect(allowedAdminStatusTransitions('CANCELED')).toEqual([]);
  });
});

describe('acompanhamento — regras usadas pelas ações do ADMIN', () => {
  const ev = (evento: TrackingEvent, registradoPor: string | null = null) => ({
    evento,
    observacao: null,
    createdAt: new Date('2026-10-03T10:00:00Z'),
    registradoPor,
  });

  it('pode avançar enquanto não estiver cancelado, reembolsado ou entregue', () => {
    expect(trackingClosedReason('PENDING', [ev('COMPRA_CONFIRMADA')])).toBe(
      null,
    );
    expect(trackingClosedReason('CANCELED', [ev('COMPRA_CONFIRMADA')])).toMatch(
      /cancelado ou reembolsado/,
    );
    expect(trackingClosedReason('REFUNDED', [ev('COMPRA_CONFIRMADA')])).toMatch(
      /cancelado ou reembolsado/,
    );
    expect(
      trackingClosedReason('SHIPPED', [
        ev('COMPRA_CONFIRMADA'),
        ev('ENTREGUE'),
      ]),
    ).toMatch(/já entregue/);
  });

  it('registradoPor só aparece com comResponsavel (visão do ADMIN)', () => {
    const events = [
      ev('COMPRA_CONFIRMADA'),
      ev('DESPACHADO', 'admin@teste.local'),
    ];

    const cliente = resolveTracking('PIAZADA#AAAAAA', events);
    const admin = resolveTracking('PIAZADA#AAAAAA', events, {
      comResponsavel: true,
    });

    expect(JSON.stringify(cliente)).not.toContain('registradoPor');
    expect(admin.atual).toMatchObject({ registradoPor: 'admin@teste.local' });
    expect(admin.etapas.slice(0, 2)).toMatchObject([
      { evento: 'COMPRA_CONFIRMADA', registradoPor: null },
      { evento: 'DESPACHADO', registradoPor: 'admin@teste.local' },
    ]);
    expect(admin.etapas[2]).not.toHaveProperty('registradoPor');
  });
});
