/**
 * Mensagem de uma falha no login. Só a resposta do servidor (400/401) pode
 * dizer que as credenciais estão erradas; sem resposta, é conexão.
 */
export default function getLoginErrorMessage(error) {
  const status = error?.response?.status;

  if (status === 400 || status === 401) {
    const message = error.response.data?.message;

    return typeof message === "string" && status === 400
      ? message
      : "E-mail ou senha inválidos.";
  }

  if (status) {
    return "O servidor não conseguiu concluir o login agora. Tente novamente em instantes.";
  }

  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
    return "O servidor demorou para responder. Tente novamente em instantes.";
  }

  return "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
}
