import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { PanelLeft, Menu } from "lucide-react";

import HeaderLogo from "./HeaderLogo";
import HeaderSearch from "./HeaderSearch";
import HeaderActions from "./HeaderActions";
import HeaderNavigation from "./HeaderNavigation";
import HeaderMobile from "./HeaderMobile/HeaderMobile";
import CartDrawer from "../CartDrawer/CartDrawer";

import "./Header.css";

export default function Header({ onToggleSidebar }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const { pathname, search } = useLocation();

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Qualquer troca de rota (link, busca, voltar do navegador) fecha o menu
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, search]);

  return (
    <>
      <header className="header">
        <div className="header-container">
          <div className="header-left">
            <button
              type="button"
              className="sidebar-toggle"
              onClick={onToggleSidebar}
              title="Abrir menu"
            >
              <PanelLeft size={22} />
            </button>

            <HeaderLogo onClick={closeMenu} />
          </div>

          <HeaderNavigation />

          <HeaderSearch onSearch={closeMenu} />

          <HeaderActions />

          <button
            type="button"
            className="header-menu-toggle"
            aria-label="Abrir menu"
            aria-expanded={menuOpen}
            aria-controls="header-mobile-menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={24} />
          </button>
        </div>

        <HeaderMobile open={menuOpen} onClose={closeMenu} />
      </header>

      {/* Aberta/fechada pelo CartContext (Header e página de produto) */}
      <CartDrawer />
    </>
  );
}
