import { OrderStatus, PaymentMethod } from '@prisma/client';

/**
 * Política de prazo de pagamento dos pedidos (decisão comercial).
 *
 * - O prazo conta da CRIAÇÃO do pedido (é quando o estoque é baixado):
 *   Pix 2 horas, cartão de crédito 24 horas. Fica gravado em `expiraEm`.
 * - O link da InfinitePay é emitido com valid_until = expiraEm.
 * - Pedido aberto (PENDING ou WAITING_PAYMENT) vence em `expiraEm`; se um
 *   link pode ter sido emitido (order_nsu reservado), só depois de mais
 *   30 minutos de carência, para absorver webhooks atrasados.
 * - Novo link (ou reaproveitamento) só com pelo menos 5 minutos de prazo.
 * - InfinitePay indisponível ao conferir um aviso de pagamento pendente:
 *   a expiração é adiada por no máximo 24 horas além do vencimento.
 * - No máximo 3 pedidos abertos por cliente.
 */
const MINUTO = 60 * 1000;
const HORA = 60 * MINUTO;

export const PRAZO_PAGAMENTO_MS: Readonly<
  Partial<Record<PaymentMethod, number>>
> = {
  [PaymentMethod.PIX]: 2 * HORA,
  [PaymentMethod.CREDIT_CARD]: 24 * HORA,
};

/** Formas fora do checkout online (pedidos antigos) seguem o prazo do Pix. */
export const PRAZO_PAGAMENTO_PADRAO_MS = 2 * HORA;

export const CARENCIA_WEBHOOK_MS = 30 * MINUTO;
export const MINIMO_PARA_LINK_MS = 5 * MINUTO;
export const ADIAMENTO_MAXIMO_MS = 24 * HORA;
export const INTERVALO_VERIFICACAO_MS = 5 * MINUTO;

export const LIMITE_PEDIDOS_ABERTOS = 3;

export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.WAITING_PAYMENT,
];

/** Autor das ações automáticas no histórico e nas movimentações. */
export const SISTEMA_EXPIRACAO = 'Sistema (expiração automática)';

export function isOpenOrder(status: OrderStatus) {
  return OPEN_ORDER_STATUSES.includes(status);
}

export function paymentWindowMs(metodo: PaymentMethod) {
  return PRAZO_PAGAMENTO_MS[metodo] ?? PRAZO_PAGAMENTO_PADRAO_MS;
}

/** expiraEm de um pedido criado agora com esta forma de pagamento. */
export function paymentDeadline(metodo: PaymentMethod, criadoEm: Date) {
  return new Date(criadoEm.getTime() + paymentWindowMs(metodo));
}

export interface DeadlineSource {
  expiraEm: Date | null;
  createdAt: Date;
  pagamento: {
    metodo: PaymentMethod;
    gatewayOrderNsu: string | null;
    linkValidoAte: Date | null;
  } | null;
}

/** Prazo do pedido (pedido sem expiraEm gravado: conta da criação). */
export function deadlineOf(order: DeadlineSource) {
  return (
    order.expiraEm ??
    paymentDeadline(
      order.pagamento?.metodo ?? PaymentMethod.PIX,
      order.createdAt,
    )
  );
}

/**
 * Momento a partir do qual o pedido aberto pode ser expirado: o prazo, mais
 * a carência quando um link pode ter sido emitido (order_nsu reservado). O
 * link vence no valid_until (= linkValidoAte), que nunca passa do prazo.
 */
export function expirationMoment(order: DeadlineSource) {
  const prazo = deadlineOf(order);
  const link = order.pagamento?.gatewayOrderNsu
    ? (order.pagamento.linkValidoAte ?? prazo)
    : null;

  if (!link) return prazo;

  const fim = Math.max(prazo.getTime(), link.getTime());

  return new Date(fim + CARENCIA_WEBHOOK_MS);
}

/** Até quando a expiração pode ser adiada por indisponibilidade da InfinitePay. */
export function deferralLimit(order: DeadlineSource) {
  return new Date(expirationMoment(order).getTime() + ADIAMENTO_MAXIMO_MS);
}

const BRASILIA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** "20/12/2026 12:00" no horário de Brasília (histórico e mensagens). */
export function formatBrasilia(date: Date) {
  return BRASILIA.format(date).replace(',', '');
}

/** "2 horas" / "24 horas" (texto do histórico). */
export function describeWindow(metodo: PaymentMethod) {
  const horas = Math.round(paymentWindowMs(metodo) / HORA);

  return `${horas} ${horas === 1 ? 'hora' : 'horas'}`;
}
