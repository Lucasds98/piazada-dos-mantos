import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

import { Button } from "../Ui";

// Mesmo visual do Modal da Ui (sem alterá-lo); a acessibilidade fica aqui
import "../Ui/Modal/Modal.css";
import "./LoginRequiredModal.css";

const FOCAVEIS =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// Focáveis de verdade agora: habilitados, visíveis e ainda no diálogo
// (a lista é refeita a cada Tab, então itens removidos somem dela)
function focaveisDe(dialog) {
  return [...dialog.querySelectorAll(FOCAVEIS)].filter((el) => {
    if (el.disabled || el.closest("[hidden], [inert], [aria-hidden='true']")) {
      return false;
    }

    const style = window.getComputedStyle(el);

    return style.display !== "none" && style.visibility !== "hidden";
  });
}

/**
 * Aviso para visitantes: favoritos exigem conta. Não navega sozinho;
 * quem decide o destino é o FavoritesProvider.
 */
export default function LoginRequiredModal({
  open = false,
  onClose,
  onLogin,
  onRegister,
}) {
  const titleId = useId();
  const descriptionId = useId();

  const dialogRef = useRef(null);
  const loginRef = useRef(null);

  // Sempre o onClose mais recente, sem reinstalar o listener a cada render
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Enquanto aberto: foco inicial em "Entrar" e teclado tratado no document
  // (funciona mesmo se o foco sair do diálogo, ex.: clique no texto).
  // Ao fechar: remove o listener e devolve o foco a quem abriu, se ainda existir.
  useEffect(() => {
    if (!open) return undefined;

    const opener = document.activeElement;

    loginRef.current?.focus();

    function handleKeyDown(e) {
      const dialog = dialogRef.current;

      if (!dialog) return;

      if (e.key === "Escape") {
        // Só este modal fecha (não o menu mobile, o carrinho etc.)
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (e.key !== "Tab") return;

      const focaveis = focaveisDe(dialog);
      const atual = document.activeElement;

      e.preventDefault();

      if (!focaveis.length) {
        dialog.focus();
        return;
      }

      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      const indice = focaveis.indexOf(atual);

      // Foco fora da lista (corpo da página, o próprio diálogo, item removido)
      if (indice === -1) {
        (e.shiftKey ? ultimo : primeiro).focus();
        return;
      }

      const proximo = e.shiftKey ? indice - 1 : indice + 1;

      focaveis[(proximo + focaveis.length) % focaveis.length].focus();
    }

    // Captura: roda antes dos listeners globais de Escape de outros componentes
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);

      if (opener?.isConnected && typeof opener.focus === "function") {
        opener.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="mantos-modal-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        className="mantos-modal login-required-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        // Clique em texto ou área vazia mantém o foco dentro do diálogo
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mantos-modal-header">
          <h2 id={titleId} className="mantos-modal-title">
            Entre para salvar seus favoritos.
          </h2>

          <button
            type="button"
            className="mantos-modal-close"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="mantos-modal-body">
          <p id={descriptionId} className="login-required-modal-texto">
            Crie sua conta ou entre para guardar esta camisa na sua lista de
            favoritos.
          </p>

          <div className="login-required-modal-acoes">
            <Button ref={loginRef} onClick={onLogin} fullWidth>
              Entrar
            </Button>

            <Button variant="outlined" onClick={onRegister} fullWidth>
              Criar conta
            </Button>

            <Button
              variant="text"
              color="secondary"
              onClick={onClose}
              fullWidth
            >
              Agora não
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
