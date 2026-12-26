import { useCallback, useRef, useState } from "react";

import { createOrder } from "../api/orders";
import getApiErrorMessage from "../utils/getApiErrorMessage";

// Mensagem do erro da criação. Mensagens de regra do backend (400/404/409)
// são exibidas como vieram; erros internos viram mensagem genérica.
function orderError(error) {
  const status = error?.response?.status ?? null;

  if (!error?.response) {
    // Sem resposta (rede/timeout): o pedido pode ter sido criado mesmo assim
    return {
      status,
      mensagem:
        "Não recebemos a confirmação do pedido. Conferimos seu carrinho: se os itens continuarem nele, tente novamente.",
    };
  }

  if (status === 401) {
    // O interceptor do http.js já leva ao login
    return {
      status,
      mensagem: "Sua sessão expirou. Entre novamente para finalizar o pedido.",
    };
  }

  if (status >= 500) {
    return {
      status,
      mensagem:
        "Não foi possível finalizar o pedido agora. Tente novamente em instantes.",
    };
  }

  // Total diferente do revisado: nada foi criado; o backend devolve os
  // novos valores para o cliente confirmar
  const data = error.response.data;

  if (
    status === 409 &&
    data?.code === "TOTAL_ALTERADO" &&
    [data.subtotal, data.frete, data.total].every(Number.isFinite)
  ) {
    return {
      status,
      code: "TOTAL_ALTERADO",
      mensagem: getApiErrorMessage(
        error,
        "O total do pedido mudou desde a sua revisão."
      ),
      valores: {
        subtotal: data.subtotal,
        frete: data.frete,
        total: data.total,
      },
    };
  }

  // Frete a combinar ou outra cidade: sem valor, nenhum pedido é criado
  if (status === 409 && data?.code === "FRETE_NAO_CALCULADO") {
    return {
      status,
      code: "FRETE_NAO_CALCULADO",
      mensagem: getApiErrorMessage(
        error,
        "O frete deste endereço precisa ser combinado com a loja."
      ),
    };
  }

  // Estoque acabou entre o carrinho e a finalização: nada foi criado; o
  // backend informa o que pode seguir sob encomenda (com prazo)
  if (
    status === 409 &&
    data?.code === "MODO_ALTERADO" &&
    Array.isArray(data.itens) &&
    data.itens.length
  ) {
    return {
      status,
      code: "MODO_ALTERADO",
      mensagem: getApiErrorMessage(
        error,
        "O estoque de alguns itens acabou durante a finalização."
      ),
      itens: data.itens,
    };
  }

  // Limite de pedidos aguardando pagamento: o cliente paga ou cancela um
  if (status === 409 && data?.code === "LIMITE_PEDIDOS_ABERTOS") {
    return {
      status,
      code: "LIMITE_PEDIDOS_ABERTOS",
      mensagem: getApiErrorMessage(
        error,
        "Você já tem pedidos demais aguardando pagamento."
      ),
    };
  }

  const fallback =
    {
      400: "Confira os dados do pedido e tente novamente.",
      404: "Endereço ou produto não encontrado. Revise o pedido e tente novamente.",
      409: "Seu carrinho foi alterado. Revise os itens e tente novamente.",
    }[status] ?? "Não foi possível finalizar o pedido.";

  return { status, mensagem: getApiErrorMessage(error, fallback) };
}

/**
 * Criação do pedido (POST /orders). Uma criação por vez: cliques repetidos
 * são ignorados e, depois de criado, o hook não cria outro pedido.
 * Retorna `{ order }` ou `{ error }` (`null` se ignorado).
 */
export default function useCreateOrder() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const lockedRef = useRef(false);

  const submit = useCallback(
    async ({
      enderecoId,
      metodoPagamento,
      totalEsperado,
      conversoesConfirmadas,
    }) => {
      if (lockedRef.current) return null;

      lockedRef.current = true;
      setSubmitting(true);
      setError(null);

      try {
        const order = await createOrder({
          enderecoId,
          metodoPagamento,
          totalEsperado,
          conversoesConfirmadas,
        });

        // Pedido criado: mantém o bloqueio (não cria de novo)
        return { order };
      } catch (err) {
        console.error(err);

        const parsed = orderError(err);

        setError(parsed);
        lockedRef.current = false;
        setSubmitting(false);

        return { error: parsed };
      }
    },
    []
  );

  return { submit, submitting, error };
}
