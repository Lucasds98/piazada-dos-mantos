import { useCallback, useRef, useState } from "react";

import {
  correctLastTrackingEvent,
  registerTrackingEvent,
  updateCarrierTracking,
  updateOrderStatus,
} from "../api/orders";
import getApiErrorMessage from "../utils/getApiErrorMessage";

const ACTIONS = {
  status: updateOrderStatus,
  etapa: registerTrackingEvent,
  correcao: correctLastTrackingEvent,
  rastreio: updateCarrierTracking,
};

// Mensagem do erro: regras do backend (400/409) como vieram; o resto genérico
export function adminActionError(error) {
  const status = error?.response?.status ?? null;

  if (!error?.response) {
    return "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
  }

  if (status === 401) return "Sua sessão expirou. Entre novamente.";
  if (status === 403) return "Você não tem permissão para esta ação.";
  if (status === 404) return "Pedido não encontrado.";
  if (status >= 500) {
    return "Não foi possível concluir a ação agora. Tente novamente em instantes.";
  }

  return getApiErrorMessage(error, "Não foi possível concluir a ação.");
}

/**
 * Ações do ADMIN sobre um pedido. Uma por vez; sem atualização otimista:
 * `onSuccess` recebe o pedido devolvido pelo backend. Retorna `true` em
 * caso de sucesso (o erro fica em `error`).
 */
export default function useAdminOrderActions(orderId, onSuccess) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const lockedRef = useRef(false);

  const run = useCallback(
    async (action, payload) => {
      if (lockedRef.current) return false;

      lockedRef.current = true;
      setPending(action);
      setError(null);

      try {
        const order = await ACTIONS[action](orderId, payload);

        onSuccess?.(order);
        return true;
      } catch (err) {
        console.error(err);

        setError({ action, mensagem: adminActionError(err) });
        return false;
      } finally {
        lockedRef.current = false;
        setPending(null);
      }
    },
    [orderId, onSuccess]
  );

  const clearError = useCallback(() => setError(null), []);

  return { run, pending, error, clearError };
}
