import { OrderStatus } from '@prisma/client';

/**
 * Máquina de estados do status INTERNO do pedido (única fonte da regra).
 * Só avança; sem saltos além de PENDING → PAID. Cancelamento e reembolso
 * ficam para uma fase própria (nenhuma transição leva a eles por enquanto).
 */
export const ORDER_STATUS_TRANSITIONS: Readonly<
  Record<OrderStatus, readonly OrderStatus[]>
> = {
  [OrderStatus.PENDING]: [OrderStatus.WAITING_PAYMENT, OrderStatus.PAID],
  [OrderStatus.WAITING_PAYMENT]: [OrderStatus.PAID],
  [OrderStatus.PAID]: [OrderStatus.PROCESSING],
  [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELED]: [],
  [OrderStatus.REFUNDED]: [],
};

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

/** Próximos status possíveis a partir do atual. */
export function allowedStatusTransitions(
  from: OrderStatus,
): readonly OrderStatus[] {
  return ORDER_STATUS_TRANSITIONS[from] ?? [];
}

export function canChangeStatus(from: OrderStatus, to: OrderStatus) {
  return allowedStatusTransitions(from).includes(to);
}
