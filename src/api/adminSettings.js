import http from "./http";

// Configurações comerciais (somente ADMIN: o backend responde 403 aos demais).
// Resposta: { valores, versao, atualizadoEm, ausentes, invalidas }
export async function getAdminSettings() {
  const { data } = await http.get("/admin/settings");
  return data;
}

// Envia SÓ os campos alterados + `versao` (a versão que foi aberta). Se outra
// pessoa salvou nesse meio-tempo, o backend responde 409 CONFLITO_CONFIGURACAO.
export async function updateAdminSettings(payload) {
  const { data } = await http.patch("/admin/settings", payload);
  return data;
}
