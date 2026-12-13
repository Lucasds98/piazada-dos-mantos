// Mensagem da API quando for um texto amigável; caso contrário, o fallback.
// Listas de validação do DTO (arrays técnicos) usam o fallback.
export default function getApiErrorMessage(error, fallback) {
  const message = error?.response?.data?.message;

  return (typeof message === "string" && message) || fallback;
}
