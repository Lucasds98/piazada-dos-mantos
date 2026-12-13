import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

import { quoteShipping } from "../api/shipping";

const onlyDigits = (value) => String(value ?? "").replace(/\D/g, "");

// Máscara visual 00000-000 (a validação continua sendo do backend)
export function maskCep(value) {
  const digits = onlyDigits(value).slice(0, 8);

  return digits.length > 5
    ? `${digits.slice(0, 5)}-${digits.slice(5)}`
    : digits;
}

// Identifica o carrinho cotado: qualquer mudança invalida a cotação
function cartSignature(items) {
  return (items ?? [])
    .map((item) => `${item.id}:${item.quantidade}:${item.valorUnitario}`)
    .join("|");
}

// Mensagem do erro da cotação; o backend é a autoridade das regras
function quoteError(error) {
  const status = error?.response?.status;
  const message = error?.response?.data?.message;
  const text = typeof message === "string" && message ? message : null;

  if (!error?.response) {
    return {
      tipo: "indisponivel",
      mensagem: "Não foi possível conectar ao servidor. Tente novamente.",
    };
  }

  if (status === 409) {
    // Fora da área de entrega local (ou outra regra de negócio)
    return {
      tipo: "cobertura",
      mensagem: text ?? "Não entregamos neste CEP.",
    };
  }

  if (status === 400) {
    // Listas técnicas do DTO viram mensagem amigável
    return {
      tipo: "invalido",
      mensagem: text ?? "CEP inválido. Confira os 8 dígitos.",
    };
  }

  if (status === 503) {
    // Frete não configurado ou provedor de CEP fora do ar: o texto do backend
    // pode citar configurações internas, então o cliente vê uma mensagem genérica
    return {
      tipo: "indisponivel",
      mensagem:
        "Não foi possível calcular o frete agora. Tente novamente em instantes.",
    };
  }

  if (status === 401) {
    // O interceptor do http.js já leva ao login
    return { tipo: "erro", mensagem: "Sua sessão expirou. Entre novamente." };
  }

  return { tipo: "erro", mensagem: "Não foi possível calcular o frete." };
}

/**
 * Cotação de frete (Carrinho e Checkout). Calcula somente ao chamar
 * `calcular()` (nunca a cada tecla) e descarta a cotação quando o carrinho
 * ou o CEP mudam. Subtotal, frete e total exibidos vêm da resposta do backend.
 */
export default function useShippingQuote(items) {
  const [cep, setCepValue] = useState("");
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const signature = cartSignature(items);
  const signatureRef = useRef(signature);
  const loadingRef = useRef(false);

  const cepRef = useRef(cep);

  signatureRef.current = signature;
  cepRef.current = cep;

  // Carrinho mudou: a cotação anterior não vale mais (CEP é mantido)
  useEffect(() => {
    setQuote((current) =>
      current && current.signature !== signature ? null : current
    );
    setError(null);
  }, [signature]);

  const setCep = useCallback((value) => {
    setCepValue(maskCep(value));
    // Outro CEP: a cotação exibida era para o anterior
    setQuote(null);
    setError(null);
  }, []);

  const podeCalcular = onlyDigits(cep).length === 8 && !loading;

  const calcular = useCallback(async () => {
    const digits = onlyDigits(cep);

    // Impede cliques duplicados enquanto calcula
    if (loadingRef.current || digits.length !== 8) return;

    const requestSignature = signatureRef.current;
    const isStale = () =>
      requestSignature !== signatureRef.current ||
      digits !== onlyDigits(cepRef.current);

    loadingRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const data = await quoteShipping(digits);

      // Carrinho ou CEP mudou durante a requisição: resultado descartado
      if (isStale()) return;

      setQuote({ ...data, signature: requestSignature, cepCotado: digits });
    } catch (err) {
      console.error(err);

      if (isStale()) return;

      const parsed = quoteError(err);

      setQuote(null);
      setError(parsed);

      // Falha do serviço é transitória: avisa também por toast
      if (parsed.tipo === "indisponivel") {
        toast.error(parsed.mensagem, { id: "shipping-quote" });
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [cep]);

  // Só vale para o carrinho e o CEP atuais
  const cotacao =
    quote &&
    quote.signature === signature &&
    quote.cepCotado === onlyDigits(cep)
      ? quote
      : null;

  return {
    cep,
    setCep,
    calcular,
    podeCalcular,
    loading,
    error,
    cotacao,
  };
}
