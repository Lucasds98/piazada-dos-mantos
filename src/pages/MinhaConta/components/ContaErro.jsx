import { AlertTriangle } from "lucide-react";

import { Button } from "../../../components/Ui";

/**
 * Erro ao carregar uma seção da conta. Sessão expirada (401) já leva ao
 * login pelo interceptor do http.js; aqui fica a mensagem para os demais.
 */
export default function ContaErro({ error, mensagem, onRetry }) {
  const status = error?.response?.status;

  const texto =
    status === 401
      ? "Sua sessão expirou. Entre novamente para continuar."
      : !error?.response
        ? "Sem conexão com o servidor. Verifique sua internet e tente novamente."
        : mensagem;

  return (
    <div className="minha-conta-erro" role="alert">
      <AlertTriangle size={20} aria-hidden="true" />
      <p>{texto}</p>
      {onRetry && status !== 401 && (
        <Button variant="outlined" size="sm" onClick={onRetry}>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}
