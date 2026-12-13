// Formas de pagamento aceitas pelo backend (enum PaymentMethod). Sem gateway:
// o pedido é registrado com o pagamento pendente.
export const PAYMENT_METHODS = [
  { value: "PIX", label: "Pix" },
  { value: "CREDIT_CARD", label: "Cartão de crédito" },
  { value: "DEBIT_CARD", label: "Cartão de débito" },
  { value: "BOLETO", label: "Boleto" },
  { value: "CASH", label: "Dinheiro" },
];

const ORDER_STATUS_LABELS = {
  PENDING: "Pendente",
  WAITING_PAYMENT: "Aguardando pagamento",
  PAID: "Pago",
  PROCESSING: "Em preparação",
  SHIPPED: "Enviado",
  DELIVERED: "Entregue",
  CANCELED: "Cancelado",
  REFUNDED: "Reembolsado",
};

const PAYMENT_STATUS_LABELS = {
  PENDING: "Pendente",
  PAID: "Pago",
  FAILED: "Não aprovado",
  REFUNDED: "Reembolsado",
};

export function getPaymentMethodLabel(method) {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? method;
}

export function getOrderStatusLabel(status) {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export function getPaymentStatusLabel(status) {
  return PAYMENT_STATUS_LABELS[status] ?? status;
}

// Cor do selo de status (apresentação; o valor real é sempre o do backend)
const ORDER_STATUS_COLORS = {
  PENDING: "warning",
  WAITING_PAYMENT: "warning",
  PAID: "success",
  PROCESSING: "primary",
  SHIPPED: "primary",
  DELIVERED: "success",
  CANCELED: "danger",
  REFUNDED: "secondary",
};

export function getOrderStatusColor(status) {
  return ORDER_STATUS_COLORS[status] ?? "secondary";
}

export function formatOrderDate(value, { withTime = false } = {}) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime && { hour: "2-digit", minute: "2-digit" }),
  });
}

// "05/10/2026 às 14:32" (acompanhamento)
export function formatOrderDateTime(value) {
  const date = formatOrderDate(value);

  if (!date) return "";

  const hora = new Date(value).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${date} às ${hora}`;
}

/**
 * Erro ao carregar pedidos, sem detalhes internos do backend.
 * 401 já é tratado pelo interceptor do http.js (leva ao login).
 */
export function getOrderLoadError(error, { lista = false } = {}) {
  const status = error?.response?.status ?? null;

  if (!error?.response) {
    return {
      title: "Não foi possível conectar ao servidor.",
      description: "Verifique sua conexão e tente novamente.",
      canRetry: true,
    };
  }

  if (status === 401) {
    return {
      title: "Sua sessão expirou.",
      description: "Entre novamente para ver seus pedidos.",
      canRetry: false,
    };
  }

  if (status === 403) {
    return {
      title: "Você não tem permissão para ver este pedido.",
      description: "Confira se está conectado com a conta certa.",
      canRetry: false,
    };
  }

  // 400 (id inválido) e 404 (inexistente ou de outra conta)
  if (!lista && (status === 404 || status === 400)) {
    return {
      title: "Pedido não encontrado.",
      description: "Ele não existe ou não pertence à sua conta.",
      canRetry: false,
      notFound: true,
    };
  }

  return {
    title: lista
      ? "Não foi possível carregar seus pedidos."
      : "Não foi possível carregar o pedido.",
    description: "Tente novamente em instantes.",
    canRetry: true,
  };
}
