import { X } from "lucide-react";
import "./Modal.css";

export default function Modal({
  open = false,
  onClose,
  title,
  children,
  width = 600,
  showClose = true,
  className = "",
}) {
  if (!open) return null;

  return (
    <div className="mantos-modal-overlay" onClick={onClose}>
      <div
        className={`mantos-modal ${className}`}
        style={{ width }}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || showClose) && (
          <div className="mantos-modal-header">
            {title && <h2 className="mantos-modal-title">{title}</h2>}

            {showClose && (
              <button
                className="mantos-modal-close"
                onClick={onClose}
                aria-label="Fechar"
              >
                <X size={22} />
              </button>
            )}
          </div>
        )}

        <div className="mantos-modal-body">{children}</div>
      </div>
    </div>
  );
}
