import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { FiMenu } from "react-icons/fi";

import "../styles/admin-theme.css";
import "./adminLayout.css";
import AdminSidebar from "../pages/admin/SidebarAdm/AdminSidebar";
import adminMenu from "../config/adminMenu";

// Até aqui a sidebar deixa de ser fixa: vira trilho de ícones (tablet) ou
// menu recolhível (celular), aberto pelo botão do cabeçalho do admin.
// Mantenha em sincronia com adminLayout.css / AdminSidebar.css.
const COMPACTO = "(max-width: 1024px)";

function useMatchMedia(query) {
  const [matches, setMatches] = useState(
    () => window.matchMedia?.(query).matches ?? false
  );

  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;

    const onChange = () => setMatches(media.matches);

    onChange();
    media.addEventListener("change", onChange);

    return () => media.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

// Rótulo da seção atual (o item do menu com o prefixo mais longo)
function secaoAtual(pathname) {
  const itens = adminMenu.flatMap((section) => section.items);

  const atual = itens
    .filter(
      (item) =>
        pathname === item.to ||
        (!item.end && pathname.startsWith(`${item.to}/`))
    )
    .sort((a, b) => b.to.length - a.to.length)[0];

  return atual?.label ?? "Painel";
}

export default function AdminLayout() {
  const location = useLocation();

  console.log(location.pathname);

  const compacto = useMatchMedia(COMPACTO);
  const [menuAberto, setMenuAberto] = useState(false);
  const botaoMenuRef = useRef(null);
  const devolverFocoRef = useRef(false);

  // Fechado pelo usuário (Esc, fundo, X ou uma opção): o foco volta ao botão
  const fecharMenu = useCallback(() => {
    devolverFocoRef.current = true;
    setMenuAberto(false);
  }, []);

  // Navegou (inclusive pelo voltar do navegador) ou voltou ao desktop: fecha
  useEffect(() => {
    setMenuAberto(false);
  }, [location.pathname, compacto]);

  // Menu aberto: Esc fecha e a página atrás não rola
  useEffect(() => {
    if (!menuAberto) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape") fecharMenu();
    };

    const overflowAnterior = document.body.style.overflow;

    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflowAnterior;
    };
  }, [menuAberto, fecharMenu]);

  const modal = compacto && menuAberto;

  // Só depois de renderizar: antes disso o botão ainda está inerte
  useEffect(() => {
    if (modal || !devolverFocoRef.current) return;

    devolverFocoRef.current = false;
    botaoMenuRef.current?.focus();
  }, [modal]);

  return (
    <div className={`admin-layout ${modal ? "admin-layout--menu-aberto" : ""}`}>
      <AdminSidebar
        id="admin-sidebar"
        compacto={compacto}
        aberto={modal}
        onFechar={fecharMenu}
      />

      {modal && (
        <div
          className="admin-overlay"
          onClick={fecharMenu}
          aria-hidden="true"
        />
      )}

      {/* Com o menu aberto, o resto da tela fica inerte (foco preso no menu) */}
      <div className="admin-main" inert={modal}>
        <header className="admin-topbar">
          <button
            ref={botaoMenuRef}
            type="button"
            className="admin-menu-button"
            aria-label="Abrir menu administrativo"
            aria-controls="admin-sidebar"
            aria-expanded={modal}
            onClick={() => setMenuAberto(true)}
          >
            <FiMenu aria-hidden="true" />
          </button>

          <span className="admin-topbar-titulo">
            <span className="admin-topbar-marca">Admin</span>
            <span aria-hidden="true">·</span>
            <span>{secaoAtual(location.pathname)}</span>
          </span>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
