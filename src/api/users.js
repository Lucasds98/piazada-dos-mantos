import http from "./http";

// Minha Conta: sempre o usuário do token (o backend não recebe id de usuário).

// Perfil seguro: { id, nome, email, telefone, cpf, perfil, provider, createdAt }
export async function getMyProfile() {
  const { data } = await http.get("/users/me");
  return data;
}

// payload: { nome?, telefone?, cpf? } — e-mail e perfil não são alteráveis
export async function updateMyProfile(payload) {
  const { data } = await http.patch("/users/me", payload);
  return data;
}

// payload: { senhaAtual, novaSenha, confirmacaoSenha }
export async function changeMyPassword(payload) {
  const { data } = await http.patch("/users/me/senha", payload);
  return data;
}
