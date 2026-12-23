// Rótulos de todas as formas do enum PaymentMethod (pedidos antigos podem
// ter qualquer uma). Novos pedidos usam só ONLINE_PAYMENT_METHODS.
export const PAYMENT_METHODS = [
  { value: "PIX", label: "Pix" },
  { value: "CREDIT_CARD", label: "Cartão de crédito" },
  { value: "DEBIT_CARD", label: "Cartão de débito" },
  { value: "BOLETO", label: "Boleto" },
  { value: "CASH", label: "Dinheiro" },
];

// Checkout Integrado InfinitePay: Pix e cartão de crédito (o backend recusa
// as demais formas na criação do pedido)
export const ONLINE_PAYMENT_METHODS = PAYMENT_METHODS.filter((method) =>
  ["PIX", "CREDIT_CARD"].includes(method.value)
);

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

// Prazo de pagamento (regra do backend: Pix 2 h, cartão 24 h a partir do
// pedido). Só informativo: quem expira o pedido é o backend.
export const PAYMENT_DEADLINE_HINTS = {
  PIX: "Pague em até 2 horas",
  CREDIT_CARD: "Pague em até 24 horas",
};

// Origem do cancelamento (motivoCancelamento do backend)
const CANCELLATION_LABELS = {
  EXPIRACAO: "Expirado (prazo de pagamento encerrado)",
  CLIENTE: "Cancelado por você",
  MANUAL: "Cancelado pela loja",
};

const ADMIN_CANCELLATION_LABELS = {
  EXPIRACAO: "Expiração automática (prazo de pagamento)",
  CLIENTE: "Cancelado pelo cliente",
  MANUAL: "Cancelado pelo admin",
};

export function getCancellationLabel(motivo, { admin = false } = {}) {
  const labels = admin ? ADMIN_CANCELLATION_LABELS : CANCELLATION_LABELS;

  return labels[motivo] ?? null;
}

const SITUACAO_CANCELAMENTO = {
  EXPIRACAO: {
    tipo: "expirado",
    rotulo: "Prazo de pagamento encerrado",
    titulo: "Pedido expirado",
    descricao:
      "O prazo de pagamento terminou sem pagamento confirmado e os itens voltaram ao estoque.",
  },
  CLIENTE: {
    tipo: "cancelado",
    rotulo: "Cancelado por você",
    titulo: "Pedido cancelado por você",
    descricao: "Este pedido foi cancelado e os itens voltaram ao estoque.",
  },
  MANUAL: {
    tipo: "cancelado",
    rotulo: "Cancelado pela loja",
    titulo: "Pedido cancelado pela loja",
    descricao: "Este pedido foi cancelado pela loja.",
  },
};

const SITUACAO_CANCELADO = {
  tipo: "cancelado",
  rotulo: "Pedido cancelado",
  titulo: "Pedido cancelado",
  descricao: "Este pedido foi cancelado.",
};

const SITUACAO_AGUARDANDO = {
  tipo: "aguardando",
  rotulo: "Aguardando pagamento",
  titulo: "Aguardando a confirmação do pagamento",
  descricao:
    "O acompanhamento da compra começa depois que o pagamento for confirmado.",
};

/**
 * Situação do pedido quando o acompanhamento Piazada ainda não vale (antes
 * do pagamento) ou foi encerrado (cancelado). Só apresentação, a partir de
 * status e motivoCancelamento do backend; null = usar o acompanhamento.
 */
export function getOrderSituation(order) {
  if (["PENDING", "WAITING_PAYMENT"].includes(order?.status)) {
    return SITUACAO_AGUARDANDO;
  }

  if (order?.status === "CANCELED") {
    return (
      SITUACAO_CANCELAMENTO[order.motivoCancelamento] ?? SITUACAO_CANCELADO
    );
  }

  return null;
}

/** Selo do pedido: expirado se distingue de cancelado (status é o mesmo). */
export function getOrderBadgeLabel(order) {
  if (
    order?.status === "CANCELED" &&
    order.motivoCancelamento === "EXPIRACAO"
  ) {
    return "Expirado";
  }

  return getOrderStatusLabel(order?.status);
}

/** Prazo de pagamento já passou (o backend recusa novo pagamento). */
export function isPaymentDeadlinePast(order, agora = Date.now()) {
  if (!order?.expiraEm) return false;

  const prazo = new Date(order.expiraEm).getTime();

  return Number.isFinite(prazo) && prazo <= agora;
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
