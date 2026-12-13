import http from "./http";

// Admin de estoque (JwtAuthGuard + AdminGuard no backend).

// Estoque consolidado por tamanho. Filtros: busca, sizeId, aceitaEncomenda
// ("true"/"false"), semDisponivel, disponivelAte. Resposta: { items, total }
export async function getStock(filters = {}) {
  const params = Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) =>
        value !== "" && value !== null && value !== undefined && value !== false
    )
  );

  const { data } = await http.get("/stock", { params });
  return data;
}

// Histórico de um tamanho (mais recente primeiro).
// Resposta: { estoque, items, total, page, limit }
export async function getStockMovements(
  variantSizeId,
  { page = 1, limit = 20 } = {}
) {
  const { data } = await http.get(`/stock/${variantSizeId}/movimentacoes`, {
    params: { page, limit },
  });
  return data;
}

// ENTRY/EXIT: quanto entra/sai; ADJUSTMENT: novo total.
// Resposta: { estoque, movimentacao | null }
export async function createStockMovement(
  variantSizeId,
  { tipo, quantidade, observacao }
) {
  const { data } = await http.post(`/stock/${variantSizeId}/movimentacoes`, {
    tipo,
    quantidade,
    ...(observacao ? { observacao } : {}),
  });
  return data;
}
