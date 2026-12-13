import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { setHistoryGuard } from "../../../utils/historyGuard";

/**
 * Proteção contra perda de alterações não salvas (somente enquanto `ativo`).
 *
 * O app usa <BrowserRouter> (não é um data router), então o useBlocker do
 * React Router não está disponível. Aqui são tratados:
 * - links internos (<a> do próprio site, inclusive os do menu): a saída fica
 *   pendente até a pessoa confirmar;
 * - voltar/avançar do navegador: tratado no primeiro ouvinte de popstate
 *   (utils/historyGuard, registrado no index.js antes do roteador); o passo
 *   é desfeito e a saída fica pendente;
 * - recarregar/fechar a aba: aviso nativo do navegador (beforeunload).
 *
 * Retorna { pendente, confirmar, cancelar } para a tela exibir a pergunta.
 */
export default function useUnsavedChangesGuard(ativo) {
  const navigate = useNavigate();
  const [pendente, setPendente] = useState(null);

  // Saída confirmada: deixa a próxima navegação passar
  const liberadoRef = useRef(false);
  // popstate gerado por nós mesmos ao desfazer o voltar/avançar
  const desfazendoRef = useRef(false);

  useEffect(() => {
    if (!ativo) {
      setPendente(null);
      return undefined;
    }

    liberadoRef.current = false;

    // Recarregar/fechar a aba
    const onBeforeUnload = (event) => {
      if (liberadoRef.current) return;

      event.preventDefault();
      event.returnValue = "";
    };

    // Links internos: captura antes do React Router tratar o clique
    const onClick = (event) => {
      if (liberadoRef.current || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const link = event.target.closest?.("a[href]");

      if (!link || link.hasAttribute("download")) return;
      if (link.target && link.target !== "_self") return;

      const url = new URL(link.href, window.location.href);

      if (url.origin !== window.location.origin) return;

      const destino = url.pathname + url.search;

      if (destino === window.location.pathname + window.location.search) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setPendente({ tipo: "link", destino: destino + url.hash });
    };

    // Voltar/avançar: o React Router guarda a posição (idx) no history.state.
    // Roda no primeiro ouvinte de popstate (utils/historyGuard), antes do
    // roteador; devolver true impede o roteador de trocar de tela.
    const idxAtual = window.history.state?.idx;

    const bloquearHistorico = (event) => {
      if (liberadoRef.current) return false;

      const idxNovo = event.state?.idx;

      // Retorno do próprio desfazer: já estamos de volta a esta entrada
      if (desfazendoRef.current) {
        desfazendoRef.current = false;

        if (idxNovo === idxAtual) return true;
      }

      if (typeof idxAtual !== "number" || typeof idxNovo !== "number") {
        return false;
      }

      const delta = idxNovo - idxAtual;

      if (!delta) return false;

      // Volta para esta entrada e deixa a saída pendente
      desfazendoRef.current = true;
      window.history.go(-delta);
      setPendente({ tipo: "historico", delta });

      return true;
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    const removerGuardaHistorico = setHistoryGuard(bloquearHistorico);

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      removerGuardaHistorico();
    };
  }, [ativo]);

  const confirmar = useCallback(() => {
    if (!pendente) return;

    liberadoRef.current = true;
    setPendente(null);

    if (pendente.tipo === "link") navigate(pendente.destino);
    else window.history.go(pendente.delta);
  }, [pendente, navigate]);

  const cancelar = useCallback(() => setPendente(null), []);

  return { pendente, confirmar, cancelar };
}
