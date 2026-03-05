// components/Header/Header.jsx
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";

export default function Header() {
  const [busca, setBusca] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [openBrasil, setOpenBrasil] = useState(false);
  const [openSerieA, setOpenSerieA] = useState(false);
  const navigate = useNavigate();

  function handleBuscar(e) {
    e.preventDefault();
    if (!busca.trim()) return;
    navigate(`/buscar?q=${encodeURIComponent(busca)}`);
    setBusca("");
    setMenuOpen(false);
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  function handleNavigate(path) {
    navigate(path);
    setMenuOpen(false);
    setOpenBrasil(false);
    setOpenSerieA(false);
  }

  return (
    <header className="header">
      <div className="header-container">
        {/* LOGO */}
        <div className="brand">
          <img src="/images/logo.jpg" alt="Piazada dos Mantos" />
          <div className="brand-text">
            <strong>Piazada dos Mantos</strong>
            <span>Catálogo de Camisas</span>
          </div>
        </div>

        {/* DESKTOP NAV */}
        <nav className="desktop-nav">
          <div className="menu-item">
            <span>Brasil</span>

            <div className="dropdown level-1">
              <div className="submenu-item">
                <span>Série A</span>

                <div className="dropdown level-2">
                  <Link to="/brasil/serie-a/athletico-paranaense">
                    Athletico PR
                  </Link>
                  <Link to="/brasil/serie-a/atletico-mg">Atlético-MG</Link>
                  <Link to="/brasil/serie-a/bahia">Bahia</Link>
                  <Link to="/brasil/serie-a/botafogo">Botafogo</Link>
                  <Link to="/brasil/serie-a/bragantino">Bragantino</Link>
                  <Link to="/brasil/serie-a/corinthians">Corinthians</Link>
                  <Link to="/brasil/serie-a/coritiba">Coritiba</Link>
                  <Link to="/brasil/serie-a/cruzeiro">Cruzeiro</Link>
                  <Link to="/brasil/serie-a/remo">Remo</Link>
                  <Link to="/brasil/serie-a/vasco">Vasco</Link>
                </div>
              </div>

              <div className="submenu-item">
                <span>Série B</span>
              </div>
            </div>
          </div>
        </nav>

        {/* SEARCH */}
        <form className="header-search" onSubmit={handleBuscar}>
          <input
            type="text"
            placeholder="Pequisar..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </form>

        {/* HAMBURGER */}
        <button className="menu-toggle" onClick={() => setMenuOpen(true)}>
          ☰
        </button>
      </div>

      {/* MOBILE MENU */}
      {menuOpen && (
        <div className="mobile-menu">
          <button className="close" onClick={closeMenu}>
            ✕
          </button>
          <strong
            className={`mobile-section ${openBrasil ? "open" : ""}`}
            onClick={() => {
              setOpenBrasil(!openBrasil);
              if (openBrasil) setOpenSerieA(false);
            }}
          >
            Brasil
          </strong>

          {openBrasil && (
            <div className="mobile-submenu">
              <div
                className={`mobile-subtitle ${openSerieA ? "open" : ""}`}
                onClick={() => setOpenSerieA(!openSerieA)}
              >
                Série A
              </div>

              {openSerieA && (
                <div className="mobile-links">
                  <span
                    onClick={() =>
                      handleNavigate("/brasil/serie-a/athletico-paranaense")
                    }
                  >
                    Athletico PR
                  </span>
                  <span
                    onClick={() =>
                      handleNavigate("/brasil/serie-a/atletico-mg")
                    }
                  >
                    Atlético-MG
                  </span>
                  <span onClick={() => handleNavigate("/brasil/serie-a/bahia")}>
                    Bahia
                  </span>
                  <span
                    onClick={() => handleNavigate("/brasil/serie-a/botafogo")}
                  >
                    Botafogo
                  </span>
                  <span
                    onClick={() => handleNavigate("/brasil/serie-a/bragantino")}
                  >
                    Bragantino
                  </span>
                  <span
                    onClick={() =>
                      handleNavigate("/brasil/serie-a/corinthians")
                    }
                  >
                    Corinthians
                  </span>
                  <span
                    onClick={() => handleNavigate("/brasil/serie-a/coritiba")}
                  >
                    Coritiba
                  </span>
                  <span
                    onClick={() => handleNavigate("/brasil/serie-a/cruzeiro")}
                  >
                    Cruzeiro
                  </span>
                  <span onClick={() => handleNavigate("/brasil/serie-a/remo")}>
                    Remo
                  </span>
                  <span onClick={() => handleNavigate("/brasil/serie-a/vasco")}>
                    Vasco
                  </span>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleBuscar}>
            <input
              type="text"
              placeholder="Buscar camisa..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </form>
        </div>
      )}
    </header>
  );
}
