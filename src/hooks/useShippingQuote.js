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

// Identifica o endereço cotado: outro endereço (ou o mesmo, editado) invalida
// a cotação mesmo com CEP igual
function addressSignature(endereco) {
  if (!endereco) return "";

  const { id, numero, bairro, cidade, estado } = endereco;

  return [id, endereco.endereco, numero, bairro, cidade, estado].join("|");
}

// Mensagem do erro da cotação; o backend é a autoridade das regras
// (acao: o que o cliente tentou fazer)
function quoteError(error, acao) {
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
    // Regra de negócio do backend (ex.: item indisponível no carrinho)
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
      mensagem: `Não foi possível ${acao} agora. Tente novamente em instantes.`,
    };
  }

  if (status === 429) {
    // Limite de consultas do backend: o texto já traz o tempo de espera
    return {
      tipo: "limite",
      mensagem:
        text ??
        "Muitas consultas de frete. Aguarde um pouco e tente novamente.",
    };
  }

  if (status === 401) {
    // O interceptor do http.js já leva ao login
    return { tipo: "erro", mensagem: "Sua sessão expirou. Entre novamente." };
  }

  return { tipo: "erro", mensagem: `Não foi possível ${acao}.` };
}

/**
 * Cotação de frete (Carrinho e Checkout). Calcula somente ao chamar
 * `calcular()` (nunca a cada tecla) e descarta a cotação quando o carrinho
 * ou o destino mudam. Subtotal, frete e total exibidos vêm do backend.
 *
 * `cotacao` só existe com frete CALCULADO (o que libera a finalização);
 * `semValor` é a resposta A_COMBINAR ou OUTRA_CIDADE. Com `endereco`
 * (checkout), a rota vai até o endereço completo. Sem ele (carrinho), só a
 * cobertura do CEP é conferida: `cobertura` = cidade atendida, sem valor.
 */
export default function useShippingQuote(items, { endereco = null } = {}) {
  const [cep, setCepValue] = useState("");
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  // A cobertura (sem endereço) depende só do CEP: mudar a quantidade não a
  // invalida
  const signature = endereco
    ? `${cartSignature(items)}#${addressSignature(endereco)}`
    : "";
  const enderecoId = endereco?.id ?? null;
  const signatureRef = useRef(signature);
  const loadingRef = useRef(false);

  const cepRef = useRef(cep);

  signatureRef.current = signature;
  cepRef.current = cep;

  // Carrinho ou endereço mudou: a cotação anterior não vale mais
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
      const data = await quoteShipping(digits, enderecoId);

      // Carrinho ou CEP mudou durante a requisição: resultado descartado
      if (isStale()) return;

      setQuote({ ...data, signature: requestSignature, cepCotado: digits });
    } catch (err) {
      console.error(err);

      if (isStale()) return;

      const parsed = quoteError(
        err,
        enderecoId ? "calcular o frete" : "verificar o CEP"
      );

      // Limite de consultas: nada mudou, a cotação já exibida continua valendo
      if (parsed.tipo !== "limite") setQuote(null);
      setError(parsed);

      // Falha do serviço é transitória: avisa também por toast
      if (parsed.tipo === "indisponivel") {
        toast.error(parsed.mensagem, { id: "shipping-quote" });
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [cep, enderecoId]);

  // Só vale para o carrinho e o destino atuais
  const atual =
    quote &&
    quote.signature === signature &&
    quote.cepCotado === onlyDigits(cep)
      ? quote
      : null;

  const calculado = atual?.resultado === "CALCULADO";
  const naoCalculado =
    atual?.resultado === "A_COMBINAR" || atual?.resultado === "OUTRA_CIDADE";

  return {
    cep,
    setCep,
    calcular,
    podeCalcular,
    loading,
    error,
    cotacao: calculado ? atual : null,
    semValor: naoCalculado ? atual : null,
    cobertura: atual?.resultado === "COBERTO" ? atual : null,
  };
}
