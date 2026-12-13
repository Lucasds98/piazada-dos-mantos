import http from "./http";

// Gestão de usuários (somente ADMIN: o backend responde 403 aos demais).

// Resposta: { items, total, page, limit, totalPages }
// Filtros vazios não são enviados (o backend recusa valores inválidos).
export async function getAdminUsers({ page, limit, busca, perfil, situacao }) {
  const params = Object.fromEntries(
    Object.entries({ page, limit, busca, perfil, situacao }).filter(
      ([, value]) => value !== undefined && value !== null && value !== ""
    )
  );

  const { data } = await http.get("/admin/users", { params });
  return data;
}

// Dados pessoais, endereços, pedidos recentes e contagens do usuário
export async function getAdminUser(id) {
  const { data } = await http.get(`/admin/users/${id}`);
  return data;
}

// Somente nome, telefone e CPF + `updatedAt` (versão lida). Se o usuário
// mudou nesse meio-tempo, o backend responde 409 CONFLITO_EDICAO.
export async function updateAdminUser(id, payload) {
  const { data } = await http.patch(`/admin/users/${id}`, payload);
  return data;
}
