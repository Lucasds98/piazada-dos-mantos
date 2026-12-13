import http from "./http";

// Endereços do usuário autenticado (o usuário vem do token; nunca enviar
// usuarioId). O backend ordena com o principal primeiro.

export async function getAddresses() {
  const { data } = await http.get("/addresses");
  return data;
}

export async function getAddress(id) {
  const { data } = await http.get(`/addresses/${id}`);
  return data;
}

export async function createAddress(payload) {
  const { data } = await http.post("/addresses", payload);
  return data;
}

export async function updateAddress(id, payload) {
  const { data } = await http.patch(`/addresses/${id}`, payload);
  return data;
}

export async function deleteAddress(id) {
  const { data } = await http.delete(`/addresses/${id}`);
  return data;
}
