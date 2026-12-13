import http from "./http";

// Buscar todas as ligas
export const getLeagues = async () => {
  const { data } = await http.get("/leagues");
  return data;
};

// Buscar liga por ID
export const getLeague = async (id) => {
  const { data } = await http.get(`/leagues/${id}`);
  return data;
};

// Criar liga
export const createLeague = async (payload) => {
  const { data } = await http.post("/leagues", payload);
  return data;
};

// Atualizar liga
export const updateLeague = async (id, payload) => {
  const { data } = await http.patch(`/leagues/${id}`, payload);
  return data;
};

// Excluir liga
export const deleteLeague = async (id) => {
  const { data } = await http.delete(`/leagues/${id}`);
  return data;
};
