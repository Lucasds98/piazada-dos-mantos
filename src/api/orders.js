import http from "./http";

// Pedidos do usuário autenticado. A criação envia SOMENTE o endereço, a
// forma de pagamento e o total revisado: itens, preços, frete e total saem do
// carrinho e são recalculados no backend (o usuário vem do token).
// `totalEsperado` é só uma trava de confirmação: se o total recalculado for
// outro, o backend responde 409 TOTAL_ALTERADO e não cria o pedido.

// Só a criação do pedido espera mais que o timeout global (10s): o backend
// pode consultar o provedor de CEP (até 2 × 5s) e a transação tem limite de
// 15s por tentativa. Se o cliente desistir antes, o servidor NÃO aborta e o
// pedido pode ser criado sem a tela saber.
export const ORDER_CREATE_TIMEOUT_MS = 60000;

// conversoesConfirmadas: [{ itemId, quantidadeEncomenda }] aceitas pelo
// cliente após um 409 MODO_ALTERADO (estoque acabou durante a compra)
export async function createOrder({
  enderecoId,
  metodoPagamento,
  totalEsperado,
  conversoesConfirmadas,
}) {
  const { data } = await http.post(
    "/orders",
    {
      enderecoId,
      metodoPagamento,
      ...(totalEsperado !== undefined && { totalEsperado }),
      ...(conversoesConfirmadas?.length && { conversoesConfirmadas }),
    },
    { timeout: ORDER_CREATE_TIMEOUT_MS }
  );
  return data;
}

// Pedidos do usuário (o backend já ordena do mais recente ao mais antigo).
// Resposta: { items: [...resumos], total }
export async function getOrders() {
  const { data } = await http.get("/orders");
  return data;
}

export async function getOrder(id) {
  const { data } = await http.get(`/orders/${id}`);
  return data;
}

// ADMIN (JwtAuthGuard + AdminGuard no backend). Todas devolvem o pedido
// atualizado na visão do ADMIN (com `acoes`).

// Status interno: a máquina de estados é do backend (inválida → 409)
export async function updateOrderStatus(id, { status, observacao }) {
  const { data } = await http.patch(`/orders/${id}/status`, {
    status,
    ...(observacao ? { observacao } : {}),
  });
  return data;
}

// Próxima etapa do acompanhamento Piazada (o backend envia o e-mail)
export async function registerTrackingEvent(id, { evento, observacao }) {
  const { data } = await http.post(`/orders/${id}/acompanhamento/eventos`, {
    evento,
    ...(observacao ? { observacao } : {}),
  });
  return data;
}

// Observação do ÚLTIMO evento (null remove)
export async function correctLastTrackingEvent(id, { observacao }) {
  const { data } = await http.patch(
    `/orders/${id}/acompanhamento/eventos/ultimo`,
    { observacao: observacao || null }
  );
  return data;
}

// Rastreio da transportadora: campo vazio = remove (previsão em AAAA-MM-DD)
export async function updateCarrierTracking(
  id,
  { transportadora, codigoRastreio, previsaoEntrega }
) {
  const { data } = await http.patch(`/orders/${id}/rastreio`, {
    transportadora: transportadora || null,
    codigoRastreio: codigoRastreio || null,
    previsaoEntrega: previsaoEntrega || null,
  });
  return data;
}
