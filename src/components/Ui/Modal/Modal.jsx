import { useRef } from "react";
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
  // O fundo só fecha o modal quando o clique foi pressionado E solto nele.
  // Pressionar dentro (ex.: selecionar o texto de um campo) e soltar no fundo
  // faz o navegador disparar o click no fundo, que é o ancestral comum: sem
  // esta checagem o modal fechava e o preenchimento era perdido.
  const pressionouNoFundo = useRef(false);
  const soltouNoFundo = useRef(false);

  if (!open) return null;

  function handleFundoClick(event) {
    const fechar =
      event.target === event.currentTarget &&
      pressionouNoFundo.current &&
      soltouNoFundo.current;

    pressionouNoFundo.current = false;
    soltouNoFundo.current = false;

    if (fechar) onClose?.(event);
  }

  return (
    <div
      className="mantos-modal-overlay"
      onMouseDown={(event) => {
        pressionouNoFundo.current = event.target === event.currentTarget;
      }}
      onMouseUp={(event) => {
        soltouNoFundo.current = event.target === event.currentTarget;
      }}
      onClick={handleFundoClick}
    >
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
