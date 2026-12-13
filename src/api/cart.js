import http from "./http";

// Todas as operações devolvem o carrinho atualizado:
// { id, items, quantidadeTotal, subtotal }

export async function getCart() {
  const response = await http.get("/cart");
  return response.data;
}

// payload: { productId, variantId, productSizeId, quantidade, patchId,
//            personalizacao, patchNome, patchNumero }
export async function addCartItem(payload) {
  const response = await http.post("/cart/items", payload);
  return response.data;
}

// payload: { quantidade?, patchId?, personalizacao?, patchNome?, patchNumero? }
export async function updateCartItem(id, payload) {
  const response = await http.patch(`/cart/items/${id}`, payload);
  return response.data;
}

export async function removeCartItem(id) {
  const response = await http.delete(`/cart/items/${id}`);
  return response.data;
}

export async function clearCart() {
  const response = await http.delete("/cart");
  return response.data;
}
