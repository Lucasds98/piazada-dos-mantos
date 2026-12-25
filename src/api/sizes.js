import http from "./http";

// Buscar o catálogo global de tamanhos (inclui inativos)
export const getSizes = async () => {
  const { data } = await http.get("/sizes");
  return data;
};

// Criar tamanho (somente ADMIN)
export const createSize = async (payload) => {
  const { data } = await http.post("/sizes", payload);
  return data;
};

// Atualizar tamanho (somente ADMIN)
export const updateSize = async (id, payload) => {
  const { data } = await http.patch(`/sizes/${id}`, payload);
  return data;
};

// Excluir tamanho (somente ADMIN; recusado se estiver em alguma versão)
export const deleteSize = async (id) => {
  const { data } = await http.delete(`/sizes/${id}`);
  return data;
};
