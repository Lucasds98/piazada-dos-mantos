import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

import "./MenuItem.css";

export default function MenuItem({ item }) {
  const [open, setOpen] = useState(false);

  const hasChildren = item.children?.length > 0;

  // País/liga: o nome abre a listagem e somente a seta abre/fecha o
  // submenu (sem hover nem foco no nome)
  if (hasChildren && item.listPath) {
    return (
      <div className={`menu-item menu-item--split ${open ? "open" : ""}`}>
        <div className="menu-row">
          <Link to={item.listPath} className="menu-link">
            {item.label}
          </Link>

          <button
            type="button"
            className="menu-toggle"
            aria-label={`${open ? "Recolher" : "Expandir"} ${item.label}`}
            aria-expanded={open}
            onClick={() => setOpen((current) => !current)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>

        {open && (
          <div className="dropdown">
            {item.children.map((child) => (
              <MenuItem key={child.id} item={child} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="menu-item">
      {item.path ? (
        <Link to={item.path} className="menu-link">
          {item.label}
        </Link>
      ) : (
        <button type="button" className="menu-title" aria-haspopup="true">
          {item.label}
        </button>
      )}

      {hasChildren && (
        <div className="dropdown">
          {item.children.map((child) => (
            <MenuItem key={child.id} item={child} />
          ))}
        </div>
      )}
    </div>
  );
}
