import http from "./http";

// Buscar todos os países
export const getCountries = async () => {
  const { data } = await http.get("/countries");
  return data;
};

// Buscar um país por ID
export const getCountry = async (id) => {
  const { data } = await http.get(`/countries/${id}`);
  return data;
};

// Criar país
export const createCountry = async (payload) => {
  const { data } = await http.post("/countries", payload);
  return data;
};

// Atualizar país
export const updateCountry = async (id, payload) => {
  const { data } = await http.patch(`/countries/${id}`, payload);
  return data;
};

// Excluir país
export const deleteCountry = async (id) => {
  const { data } = await http.delete(`/countries/${id}`);
  return data;
};
