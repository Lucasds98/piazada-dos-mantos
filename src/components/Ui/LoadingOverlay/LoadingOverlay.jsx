import Spinner from "../Spinner/Spinner";
import "./LoadingOverlay.css";

export default function LoadingOverlay({
  open = false,
  text = "Carregando...",
  blur = true,
  className = "",
}) {
  if (!open) return null;

  return (
    <div
      className={`mantos-loading-overlay ${
        blur ? "mantos-loading-overlay--blur" : ""
      } ${className}`}
    >
      <div className="mantos-loading-overlay-content">
        <Spinner size="lg" color="primary" />

        {text && <span className="mantos-loading-overlay-text">{text}</span>}
      </div>
    </div>
  );
}
