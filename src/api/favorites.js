import http from "./http";

export async function getFavorites() {
  const response = await http.get("/favorites");
  return response.data;
}

// Resposta: { created, favorite }
export async function addFavorite(productId) {
  const response = await http.post("/favorites", { productId });
  return response.data;
}

// Resposta: { success, productId, removed }
export async function removeFavorite(productId) {
  const response = await http.delete(`/favorites/${productId}`);
  return response.data;
}
