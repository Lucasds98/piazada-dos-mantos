import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { User, Heart, Package, LogOut, ChevronDown } from "lucide-react";

import "./HeaderUserMenu.css";
import useAuth from "../../../hooks/useAuth";

export default function HeaderUserMenu() {
  const { user, logout } = useAuth();

  const navigate = useNavigate();

  const [open, setOpen] = useState(false);

  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);

      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function handleLogout() {
    setOpen(false);
    logout();
    navigate("/");
  }

  const firstLetter =
    user?.nome?.charAt(0)?.toUpperCase() ||
    user?.name?.charAt(0)?.toUpperCase() ||
    "U";

  const userName = user?.nome || user?.name || "Usuário";

  const userEmail = user?.email || "";

  return (
    <div className="header-user" ref={menuRef}>
      <button
        type="button"
        className="header-user-button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Menu do usuário"
      >
        <div className="header-avatar">{firstLetter}</div>

        <div className="header-user-text">
          <small>Olá 👋</small>

          <span className="header-user-name">{userName}</span>
        </div>

        <ChevronDown size={18} className={open ? "rotate" : ""} />
      </button>

      {open && (
        <div className="header-user-dropdown">
          <div className="header-user-info">
            <div className="header-avatar large">{firstLetter}</div>

            <div>
              <strong>{userName}</strong>

              <span>{userEmail}</span>
            </div>
          </div>

          <hr />

          <Link to="/minha-conta" onClick={() => setOpen(false)}>
            <User size={18} />
            Minha Conta
          </Link>

          <Link to="/favoritos" onClick={() => setOpen(false)}>
            <Heart size={18} />
            Favoritos
          </Link>

          <Link to="/pedidos" onClick={() => setOpen(false)}>
            <Package size={18} />
            Meus Pedidos
          </Link>

          <hr />

          <button type="button" onClick={handleLogout}>
            <LogOut size={18} />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
