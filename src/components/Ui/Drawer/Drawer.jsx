import { X } from "lucide-react";
import "./Drawer.css";

export default function Drawer({
  open = false,
  onClose,
  children,
  title,
  anchor = "right",
  width = 420,
  showClose = true,
  className = "",
}) {
  return (
    <>
      <div
        className={`mantos-drawer-backdrop ${
          open ? "mantos-drawer-backdrop--open" : ""
        }`}
        onClick={onClose}
      />

      <aside
        className={`mantos-drawer mantos-drawer--${anchor} ${
          open ? "mantos-drawer--open" : ""
        } ${className}`}
        style={{
          width: anchor === "left" || anchor === "right" ? width : "100%",
        }}
      >
        {(title || showClose) && (
          <header className="mantos-drawer-header">
            {title && <h3 className="mantos-drawer-title">{title}</h3>}

            {showClose && (
              <button
                className="mantos-drawer-close"
                onClick={onClose}
                aria-label="Fechar"
              >
                <X size={22} />
              </button>
            )}
          </header>
        )}

        <div className="mantos-drawer-body">{children}</div>
      </aside>
    </>
  );
}
