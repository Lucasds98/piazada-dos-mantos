import { CheckCircle, AlertCircle, Info, AlertTriangle, X } from "lucide-react";

import "./Toast.css";

const icons = {
  success: <CheckCircle size={22} />,
  error: <AlertCircle size={22} />,
  warning: <AlertTriangle size={22} />,
  info: <Info size={22} />,
};

export default function Toast({
  type = "success",
  title,
  message,
  onClose,
  className = "",
}) {
  return (
    <div
      className={`mantos-toast mantos-toast--${type} ${className}`}
      role="alert"
    >
      <div className="mantos-toast__accent" />

      <div className="mantos-toast-icon">{icons[type]}</div>

      <div className="mantos-toast-content">
        {title && <h4 className="mantos-toast-title">{title}</h4>}

        {message && <p className="mantos-toast-message">{message}</p>}
      </div>

      <button
        className="mantos-toast-close"
        onClick={onClose}
        aria-label="Fechar"
      >
        <X size={18} />
      </button>
    </div>
  );
}
