import http from "./http";

// Buscar todas as categorias
export const getCategories = async () => {
  const { data } = await http.get("/categories");
  return data;
};

// Buscar categoria por ID
export const getCategory = async (id) => {
  const { data } = await http.get(`/categories/${id}`);
  return data;
};

// Criar categoria
export const createCategory = async (payload) => {
  const { data } = await http.post("/categories", payload);
  return data;
};

// Atualizar categoria
export const updateCategory = async (id, payload) => {
  const { data } = await http.patch(`/categories/${id}`, payload);
  return data;
};

// Excluir categoria
export const deleteCategory = async (id) => {
  const { data } = await http.delete(`/categories/${id}`);
  return data;
};
