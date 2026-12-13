import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";

import "./MobileMenuItem.css";

export default function MobileMenuItem({
  item,
  expandedItems,
  onToggle,
  onNavigate,
}) {
  const hasChildren = item.children?.length > 0;

  const isOpen = expandedItems.includes(item.id);

  const Icon = item.icon;

  // Link externo (ex.: WhatsApp): abre em nova aba
  if (item.href) {
    return (
      <a
        href={item.href}
        className="mobile-link"
        target="_blank"
        rel="noreferrer"
        onClick={onNavigate}
      >
        {Icon && <Icon aria-hidden="true" />}
        <span>{item.label}</span>
      </a>
    );
  }

  if (!hasChildren) {
    return (
      <Link to={item.path} className="mobile-link" onClick={onNavigate}>
        {Icon && <Icon aria-hidden="true" />}
        <span>{item.label}</span>
      </Link>
    );
  }

  return (
    <div className="mobile-item">
      {item.listPath ? (
        // País/liga: o nome abre a listagem e a seta expande/recolhe
        <div className="mobile-title mobile-title--split">
          <Link
            to={item.listPath}
            className="mobile-title-link"
            onClick={onNavigate}
          >
            {item.label}
          </Link>

          <button
            type="button"
            className="mobile-title-toggle"
            aria-label={`${isOpen ? "Recolher" : "Expandir"} ${item.label}`}
            aria-expanded={isOpen}
            aria-controls={`mobile-children-${item.id}`}
            onClick={() => onToggle(item.id)}
          >
            <ChevronDown size={18} className={isOpen ? "rotate" : ""} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="mobile-title"
          aria-expanded={isOpen}
          aria-controls={`mobile-children-${item.id}`}
          onClick={() => onToggle(item.id)}
        >
          <span>{item.label}</span>

          <ChevronDown size={18} className={isOpen ? "rotate" : ""} />
        </button>
      )}

      {isOpen && (
        <div id={`mobile-children-${item.id}`} className="mobile-children">
          {item.children.map((child) => (
            <MobileMenuItem
              key={child.id}
              item={child}
              expandedItems={expandedItems}
              onToggle={onToggle}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </div>
  );
}
