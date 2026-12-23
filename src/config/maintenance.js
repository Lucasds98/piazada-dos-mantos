// Modo manutenção da loja (fase de implantação).
//
// - Build de produção: LIGADO por padrão. Para desligar, gere o build com
//   REACT_APP_LOJA_EM_MANUTENCAO=false.
// - Desenvolvimento e testes: desligado; REACT_APP_LOJA_EM_MANUTENCAO=true
//   liga para conferir a página localmente.
//
// Ligado, a loja pública dá lugar à página de manutenção; o painel /admin,
// o login e a recuperação de senha continuam disponíveis.
export function isMaintenanceMode(env) {
  const valor = env.REACT_APP_LOJA_EM_MANUTENCAO;

  if (env.NODE_ENV === "production") return valor !== "false";

  return valor === "true";
}

export const MODO_MANUTENCAO = isMaintenanceMode(process.env);

// Destino padrão depois do login: em manutenção não há loja para voltar
export const DESTINO_APOS_LOGIN = MODO_MANUTENCAO ? "/admin" : "/";
