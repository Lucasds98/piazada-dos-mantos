import { useCallback, useState } from "react";

import { createPaymentCheckout, verifyOrderPayment } from "../api/orders";
import getApiErrorMessage from "../utils/getApiErrorMessage";

/**
 * Pagamento online (InfinitePay) de um pedido do cliente.
 *
 * - pagar(): pede ao backend a URL do checkout hospedado (gerada uma única
 *   vez por pedido) e leva o cliente até ela.
 * - verificar(params): no retorno, envia só os identificadores da URL; o
 *   backend consulta a InfinitePay e devolve o pedido atualizado. Nada aqui
 *   considera o pagamento confirmado por conta própria.
 */
export default function useOrderPayment(orderId, setOrder) {
  const [abrindo, setAbrindo] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState(null);

  const pagar = useCallback(async () => {
    try {
      setAbrindo(true);
      setErro(null);

      const { checkoutUrl } = await createPaymentCheckout(orderId);

      // Saindo da loja: o botão continua em "abrindo" até a troca de página
      window.location.assign(checkoutUrl);

      return true;
    } catch (err) {
      console.error(err);

      setErro({
        tipo: "checkout",
        mensagem: getApiErrorMessage(
          err,
          "Não foi possível abrir o pagamento. Tente novamente."
        ),
      });
      setAbrindo(false);

      return false;
    }
  }, [orderId]);

  const verificar = useCallback(
    async (params) => {
      try {
        setVerificando(true);
        setErro(null);

        const data = await verifyOrderPayment(orderId, params);

        setOrder(data.pedido);
        setResultado(data.resultado);

        return data.resultado;
      } catch (err) {
        console.error(err);

        setErro({
          tipo: "verificacao",
          mensagem: getApiErrorMessage(
            err,
            "Não foi possível confirmar o pagamento agora."
          ),
        });

        return null;
      } finally {
        setVerificando(false);
      }
    },
    [orderId, setOrder]
  );

  return { pagar, verificar, abrindo, verificando, resultado, erro };
}
