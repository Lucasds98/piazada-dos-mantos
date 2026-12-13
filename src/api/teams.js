import http from "./http";

// Buscar todos os times
export const getTeams = async () => {
  const { data } = await http.get("/teams");
  return data;
};

// Buscar time por ID
export const getTeam = async (id) => {
  const { data } = await http.get(`/teams/${id}`);
  return data;
};

// Criar time
export const createTeam = async (payload) => {
  const { data } = await http.post("/teams", payload);
  return data;
};

// Atualizar time
export const updateTeam = async (id, payload) => {
  const { data } = await http.patch(`/teams/${id}`, payload);
  return data;
};

// Excluir time
export const deleteTeam = async (id) => {
  const { data } = await http.delete(`/teams/${id}`);
  return data;
};
