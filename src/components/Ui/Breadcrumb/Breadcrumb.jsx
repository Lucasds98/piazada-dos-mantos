import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import "./Breadcrumb.css";

export default function Breadcrumb({ items = [], separator, className = "" }) {
  return (
    <nav className={`mantos-breadcrumb ${className}`} aria-label="breadcrumb">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;

        return (
          <div key={index} className="mantos-breadcrumb-item">
            {isLast || !item.href ? (
              <span className="mantos-breadcrumb-current">{item.label}</span>
            ) : (
              <Link to={item.href} className="mantos-breadcrumb-link">
                {item.label}
              </Link>
            )}

            {!isLast && (
              <span className="mantos-breadcrumb-separator">
                {separator || <ChevronRight size={16} />}
              </span>
            )}
          </div>
        );
      })}
    </nav>
  );
}
