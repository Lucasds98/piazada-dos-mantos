// Rótulos e mensagens da gestão de usuários (admin)

export const PERFIL_OPTIONS = [
  { value: "CUSTOMER", label: "Cliente" },
  { value: "ADMIN", label: "Administrador" },
];

export const SITUACAO_OPTIONS = [
  { value: "ativo", label: "Ativos" },
  { value: "inativo", label: "Inativos" },
];

export const PERFIL_LABEL = { ADMIN: "Administrador", CUSTOMER: "Cliente" };

export const PROVIDER_LABEL = { LOCAL: "E-mail e senha", GOOGLE: "Google" };

export const getPerfilColor = (perfil) =>
  perfil === "ADMIN" ? "warning" : "secondary";

/** Falha ao carregar a lista ou o detalhe: título, descrição e se dá para tentar de novo. */
export function getUserLoadError(error, { lista = false } = {}) {
  const status = error?.response?.status ?? null;

  if (!error?.response) {
    return {
      title: "Não foi possível conectar ao servidor.",
      description: "Verifique sua conexão e tente novamente.",
      canRetry: true,
    };
  }

  if (status === 401) {
    return {
      title: "Sua sessão expirou.",
      description: "Entre novamente para continuar.",
      canRetry: false,
    };
  }

  if (status === 403) {
    return {
      title: "Acesso restrito a administradores.",
      description: "Confira se está conectado com a conta certa.",
      canRetry: false,
    };
  }

  if (!lista && (status === 404 || status === 400)) {
    return {
      title: "Usuário não encontrado.",
      description: "Ele não existe ou o endereço da página está incorreto.",
      canRetry: false,
      notFound: true,
    };
  }

  return {
    title: lista
      ? "Não foi possível carregar os usuários."
      : "Não foi possível carregar o usuário.",
    description: "Tente novamente em instantes.",
    canRetry: true,
  };
}
