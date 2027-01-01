import http from "./http";

// Buscar os tamanhos das duas grades (inclui inativos)
export const getSizes = async () => {
  const { data } = await http.get("/sizes");
  return data;
};

// Grades adulto e infantil para o painel (somente ADMIN). Resposta:
// [{ grade, versao, tamanhos: [{ id, nome, ..., versoesVinculadas }] }]
export const getSizeGrades = async () => {
  const { data } = await http.get("/sizes/grades");
  return data;
};

// Salvar a grade inteira, na ordem de exibição (somente ADMIN). Se ela mudou
// desde a leitura (`versao`), o backend responde 409 CONFLITO_GRADE.
export const updateSizeGrade = async (grade, payload) => {
  const { data } = await http.put(`/sizes/grades/${grade}`, payload);
  return data;
};
