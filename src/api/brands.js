import http from "./http";

// Buscar todas as marcas
export const getBrands = async () => {
  const { data } = await http.get("/brands");
  return data;
};

// Buscar marca por ID
export const getBrand = async (id) => {
  const { data } = await http.get(`/brands/${id}`);
  return data;
};

// Criar marca
export const createBrand = async (payload) => {
  const { data } = await http.post("/brands", payload);
  return data;
};

// Atualizar marca
export const updateBrand = async (id, payload) => {
  const { data } = await http.patch(`/brands/${id}`, payload);
  return data;
};

// Excluir marca
export const deleteBrand = async (id) => {
  const { data } = await http.delete(`/brands/${id}`);
  return data;
};
