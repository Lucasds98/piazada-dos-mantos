import { OrderStatus, TrackingEvent } from '@prisma/client';

import {
  ORDER_STATUS_TRANSITIONS,
  allowedStatusTransitions,
  canChangeStatus,
} from './order-status.rules';
import { resolveTracking, trackingClosedReason } from './order-tracking';

const ALL = Object.values(OrderStatus);

describe('máquina de estados do status interno', () => {
  it('transições aprovadas (e somente elas)', () => {
    expect(ORDER_STATUS_TRANSITIONS).toEqual({
      PENDING: ['WAITING_PAYMENT', 'PAID'],
      WAITING_PAYMENT: ['PAID'],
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
  ] as const)('%s → %s permitido', (from, to) => {
    expect(canChangeStatus(from, to)).toBe(true);
  });

  it('nenhum retrocesso, salto extra, repetição ou cancelamento/reembolso', () => {
    const permitidas = new Set(
      ALL.flatMap((from) =>
        allowedStatusTransitions(from).map((to) => `${from}>${to}`),
      ),
    );

    for (const from of ALL) {
      expect(canChangeStatus(from, from)).toBe(false);
      expect(canChangeStatus(from, OrderStatus.CANCELED)).toBe(false);
      expect(canChangeStatus(from, OrderStatus.REFUNDED)).toBe(false);
    }

    expect(canChangeStatus('PAID', 'PENDING')).toBe(false);
    expect(canChangeStatus('PENDING', 'PROCESSING')).toBe(false);
    expect(canChangeStatus('WAITING_PAYMENT', 'SHIPPED')).toBe(false);
    expect(canChangeStatus('DELIVERED', 'SHIPPED')).toBe(false);
    expect(permitidas.size).toBe(6);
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
