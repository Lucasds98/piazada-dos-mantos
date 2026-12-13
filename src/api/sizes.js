import http from "./http";

// Buscar o catálogo global de tamanhos
export const getSizes = async () => {
  const { data } = await http.get("/sizes");
  return data;
};
