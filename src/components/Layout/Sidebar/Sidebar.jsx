import { useState } from "react";
import { Link } from "react-router-dom";

import "./Sidebar.css";

import { FiShield, FiChevronRight } from "react-icons/fi";

import useNavigation from "../../../hooks/useNavigation";
import publicMenu from "../../../config/publicMenu";

export default function Sidebar({ collapsed }) {
  const { navigation } = useNavigation();

  const [expandedItems, setExpandedItems] = useState([]);

  function handleToggle(id) {
    setExpandedItems((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  // Renderiza a árvore Esporte → País → Liga → Time do useNavigation
  function renderItem(item, level = 0) {
    const hasChildren = item.children?.length > 0;

    if (!hasChildren) {
      return (
        <Link key={item.id} to={item.path} title={item.label}>
          <span>{item.label}</span>
        </Link>
      );
    }

    const isOpen = expandedItems.includes(item.id);

    return (
      <div key={item.id} className="sidebar-group-wrapper">
        {item.listPath ? (
          // País/liga: o nome abre a listagem e a seta expande/recolhe
          <div className="sidebar-group sidebar-group--split">
            <Link
              to={item.listPath}
              className="sidebar-group-link"
              title={item.label}
            >
              {level === 0 && <FiShield />}
              <span>{item.label}</span>
            </Link>

            <button
              type="button"
              className="sidebar-group-toggle"
              aria-label={`${isOpen ? "Recolher" : "Expandir"} ${item.label}`}
              aria-expanded={isOpen}
              onClick={() => handleToggle(item.id)}
            >
              <FiChevronRight className={`arrow ${isOpen ? "open" : ""}`} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="sidebar-group"
            title={item.label}
            aria-expanded={isOpen}
            onClick={() => handleToggle(item.id)}
          >
            {level === 0 && <FiShield />}
            <span>{item.label}</span>
            <FiChevronRight className={`arrow ${isOpen ? "open" : ""}`} />
          </button>
        )}

        {isOpen && !collapsed && (
          <div className="sidebar-submenu">
            {item.children.map((child) => renderItem(child, level + 1))}
          </div>
        )}
      </div>
    );
  }

  function renderShortcut({ id, label, icon: Icon, path, href }) {
    if (href) {
      return (
        <a key={id} href={href} title={label} target="_blank" rel="noreferrer">
          <Icon />
          <span>{label}</span>
        </a>
      );
    }

    return (
      <Link key={id} to={path} title={label}>
        <Icon />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <aside className={`public-sidebar ${collapsed ? "collapsed" : ""}`}>
      <nav aria-label="Navegação da loja">
        {publicMenu.primary.map(renderShortcut)}

        {navigation.map((item) => renderItem(item))}

        {publicMenu.secondary.map(renderShortcut)}
      </nav>
    </aside>
  );
}
