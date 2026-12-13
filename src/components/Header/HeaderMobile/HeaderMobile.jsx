import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import MobileMenuItem from "./MobileMenuItem";

import HeaderSearch from "../HeaderSearch/HeaderSearch";

import useNavigation from "../../../hooks/useNavigation";
import publicMenu from "../../../config/publicMenu";

import "./HeaderMobile.css";

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled])";

// Acima desta largura o menu do Header (desktop) assume a navegação
const DESKTOP_QUERY = "(min-width: 1025px)";

export default function HeaderMobile({ open, onClose }) {
  const { navigation, loading, error } = useNavigation();

  const [expandedItems, setExpandedItems] = useState([]);

  const closeRef = useRef(null);
  const panelRef = useRef(null);

  // Enquanto aberto: Esc fecha, a página atrás não rola e o foco vai para o
  // botão de fechar. Ao voltar para a largura de desktop, o menu fecha.
  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();

        return;
      }

      // Mantém o Tab dentro do painel enquanto ele estiver aberto
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll(FOCUSABLE);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    const desktop = window.matchMedia?.(DESKTOP_QUERY);

    function handleDesktop(event) {
      if (event.matches) onClose();
    }

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    desktop?.addEventListener?.("change", handleDesktop);
    closeRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      desktop?.removeEventListener?.("change", handleDesktop);

      // Devolve o foco ao botão que abriu o menu
      if (previousFocus?.isConnected) previousFocus.focus?.();
    };
  }, [open, onClose]);

  // Submenus começam fechados a cada abertura
  useEffect(() => {
    if (!open) setExpandedItems([]);
  }, [open]);

  if (!open) return null;

  function handleToggle(id) {
    setExpandedItems((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  function renderItem(item) {
    return (
      <MobileMenuItem
        key={item.id}
        item={item}
        expandedItems={expandedItems}
        onToggle={handleToggle}
        onNavigate={onClose}
      />
    );
  }

  // Fora do <header>: o backdrop-filter do header viraria o contêiner dos
  // elementos fixos, limitando o painel e o fundo à altura do header
  return createPortal(
    <>
      <div
        className="header-mobile-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        id="header-mobile-menu"
        className="header-mobile-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <div className="header-mobile-top">
          <button
            ref={closeRef}
            type="button"
            className="header-mobile-close"
            aria-label="Fechar menu"
            onClick={onClose}
          >
            <X size={22} />
          </button>
        </div>

        <HeaderSearch onSearch={onClose} />

        <nav className="header-mobile-nav" aria-label="Navegação">
          {publicMenu.primary.map((item) => renderItem(item))}

          {loading && (
            <span className="header-mobile-status" role="status">
              Carregando times...
            </span>
          )}

          {!loading && error && (
            <span className="header-mobile-status" role="status">
              Não foi possível carregar os times.
            </span>
          )}

          {!loading && !error && navigation.length > 0 && (
            <div className="header-mobile-group">
              {navigation.map((item) => renderItem(item))}
            </div>
          )}

          {publicMenu.secondary.map((item) => renderItem(item))}
        </nav>
      </div>
    </>,
    document.body
  );
}
