import "./AdminSidebar.css";

import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { FiLogOut, FiX } from "react-icons/fi";

import adminMenu from "../../../config/adminMenu";
import useAuth from "../../../hooks/useAuth";
import logo from "../../../assets/logos/logo-192.webp";

/**
 * Navegação do admin (itens em config/adminMenu.js).
 * - Desktop (> 1024px): coluna fixa de 260px.
 * - Tablet (768–1024px): trilho só com ícones; aberta, sobrepõe o conteúdo.
 * - Celular (< 768px): fica oculta; aberta, desliza da esquerda.
 * O estado (aberta/fechada) vem do AdminLayout.
 */
export default function AdminSidebar({ id, compacto, aberto, onFechar }) {
  const asideRef = useRef(null);
  const fecharRef = useRef(null);

  // Sair desmonta o painel: o PrivateRoute leva ao login
  const { logout } = useAuth();

  // Ao abrir, o foco entra no menu
  useEffect(() => {
    if (aberto) fecharRef.current?.focus();
  }, [aberto]);

  // Aberto (modal): Tab e Shift+Tab circulam dentro do menu
  useEffect(() => {
    if (!aberto) return undefined;

    const onKeyDown = (event) => {
      if (event.key !== "Tab" || !asideRef.current) return;

      const focaveis = [
        ...asideRef.current.querySelectorAll("a[href], button:not([disabled])"),
      ];
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      const atual = document.activeElement;

      if (!asideRef.current.contains(atual)) {
        event.preventDefault();
        primeiro?.focus();
      } else if (event.shiftKey && atual === primeiro) {
        event.preventDefault();
        ultimo?.focus();
      } else if (!event.shiftKey && atual === ultimo) {
        event.preventDefault();
        primeiro?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [aberto]);

  // Trilho de ícones (tablet, fechado): o nome aparece como dica
  const trilho = compacto && !aberto;

  return (
    <aside
      ref={asideRef}
      id={id}
      className={`sidebar admin-sidebar ${aberto ? "aberta" : ""}`}
      aria-label="Menu administrativo"
      {...(aberto && { role: "dialog", "aria-modal": "true" })}
    >
      <div className="admin-sidebar-topo">
        <span className="admin-sidebar-marca">
          <img src={logo} alt="" width="40" height="40" />
          <span className="admin-sidebar-label">Piazada Admin</span>
        </span>

        <button
          ref={fecharRef}
          type="button"
          className="admin-sidebar-fechar"
          aria-label="Fechar menu administrativo"
          onClick={onFechar}
        >
          <FiX aria-hidden="true" />
        </button>
      </div>

      <nav className="sidebar-nav">
        {adminMenu.map((section) => (
          <div className="sidebar-section" key={section.title}>
            <span className="sidebar-section-title">{section.title}</span>

            {section.items.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={trilho ? item.label : undefined}
                  onClick={aberto ? onFechar : undefined}
                >
                  <Icon aria-hidden="true" />

                  <span className="admin-sidebar-label">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="admin-sidebar-rodape">
        <button
          type="button"
          className="admin-sidebar-sair"
          title={trilho ? "Sair" : undefined}
          onClick={logout}
        >
          <FiLogOut aria-hidden="true" />

          <span className="admin-sidebar-label">Sair</span>
        </button>
      </div>
    </aside>
  );
}
