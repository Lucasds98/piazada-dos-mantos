import http from "./http";

// Buscar todos os esportes
export const getSports = async () => {
  const { data } = await http.get("/sports");
  return data;
};

// Buscar esporte por ID
export const getSport = async (id) => {
  const { data } = await http.get(`/sports/${id}`);
  return data;
};

// Criar esporte
export const createSport = async (payload) => {
  const { data } = await http.post("/sports", payload);
  return data;
};

// Atualizar esporte
export const updateSport = async (id, payload) => {
  const { data } = await http.patch(`/sports/${id}`, payload);
  return data;
};

// Excluir esporte
export const deleteSport = async (id) => {
  const { data } = await http.delete(`/sports/${id}`);
  return data;
};
