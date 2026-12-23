import { OrderStatus } from '@prisma/client';

/**
 * Máquina de estados do status INTERNO do pedido (única fonte da regra).
 * Só avança; sem saltos além de PENDING → PAID. Cancelamento só antes do
 * pagamento (pedido não pago: nada a reembolsar). Cancelar depois de pago
 * e reembolso ficam para uma fase própria (decisão comercial pendente).
 */
export const ORDER_STATUS_TRANSITIONS: Readonly<
  Record<OrderStatus, readonly OrderStatus[]>
> = {
  [OrderStatus.PENDING]: [
    OrderStatus.WAITING_PAYMENT,
    OrderStatus.PAID,
    OrderStatus.CANCELED,
  ],
  [OrderStatus.WAITING_PAYMENT]: [OrderStatus.PAID, OrderStatus.CANCELED],
  [OrderStatus.PAID]: [OrderStatus.PROCESSING],
  [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELED]: [],
  [OrderStatus.REFUNDED]: [],
};

/**
 * Status que o ADMIN NÃO define manualmente: "Pago" só pode vir da
 * confirmação do pagamento pelo gateway (integração futura, E7.7).
 */
export const PAYMENT_CONFIRMATION_ONLY_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID,
];

export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  [OrderStatus.PENDING]: 'Pendente',
  [OrderStatus.WAITING_PAYMENT]: 'Aguardando pagamento',
  [OrderStatus.PAID]: 'Pago',
  [OrderStatus.PROCESSING]: 'Em preparação',
  [OrderStatus.SHIPPED]: 'Enviado',
  [OrderStatus.DELIVERED]: 'Entregue',
  [OrderStatus.CANCELED]: 'Cancelado',
  [OrderStatus.REFUNDED]: 'Reembolsado',
};

/** Próximos status possíveis a partir do atual (máquina completa). */
export function allowedStatusTransitions(
  from: OrderStatus,
): readonly OrderStatus[] {
  return ORDER_STATUS_TRANSITIONS[from] ?? [];
}

export function canChangeStatus(from: OrderStatus, to: OrderStatus) {
  return allowedStatusTransitions(from).includes(to);
}

/** Próximos status que o ADMIN pode escolher (sem os de pagamento). */
export function allowedAdminStatusTransitions(
  from: OrderStatus,
): readonly OrderStatus[] {
  return allowedStatusTransitions(from).filter(
    (to) => !PAYMENT_CONFIRMATION_ONLY_STATUSES.includes(to),
  );
}

export function canAdminChangeStatus(from: OrderStatus, to: OrderStatus) {
  return allowedAdminStatusTransitions(from).includes(to);
}
