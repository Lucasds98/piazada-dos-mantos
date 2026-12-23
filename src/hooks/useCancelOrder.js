import { useCallback, useState } from "react";

import { cancelOrder } from "../api/orders";
import getApiErrorMessage from "../utils/getApiErrorMessage";

/**
 * Cancelamento do próprio pedido pelo cliente. Quem decide se pode é o
 * backend (dono, status e pagamento); a tela só mostra a opção quando o
 * pedido traz `podeCancelar`. Em sucesso, aplica o pedido devolvido.
 * Retorna `{ ok: true }` ou `{ ok: false, erro: { code, mensagem } }`.
 */
export default function useCancelOrder(orderId, setOrder) {
  const [cancelando, setCancelando] = useState(false);
  const [erro, setErro] = useState(null);

  const cancelar = useCallback(async () => {
    try {
      setCancelando(true);
      setErro(null);

      const order = await cancelOrder(orderId);

      setOrder(order);

      return { ok: true };
    } catch (err) {
      console.error(err);

      const falha = {
        code: err?.response?.data?.code ?? null,
        mensagem: getApiErrorMessage(
          err,
          "Não foi possível cancelar o pedido. Tente novamente."
        ),
      };

      setErro(falha);

      return { ok: false, erro: falha };
    } finally {
      setCancelando(false);
    }
  }, [orderId, setOrder]);

  return { cancelar, cancelando, erro, limparErro: () => setErro(null) };
}
