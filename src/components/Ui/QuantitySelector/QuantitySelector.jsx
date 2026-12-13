import { Minus, Plus } from "lucide-react";
import "./QuantitySelector.css";

export default function QuantitySelector({
  value = 1,
  min = 1,
  max = 99,
  onChange,
  className = "",
  disabled = false,
  // Nome acessível dos botões ("Diminuir quantidade" / "Aumentar quantidade")
  label = "quantidade",
}) {
  const decrease = () => {
    if (value > min) {
      onChange?.(value - 1);
    }
  };

  const increase = () => {
    if (value < max) {
      onChange?.(value + 1);
    }
  };

  return (
    <div className={`mantos-quantity ${className}`}>
      <button
        type="button"
        className="mantos-quantity-btn"
        onClick={decrease}
        disabled={disabled || value <= min}
        aria-label={`Diminuir ${label}`}
      >
        <Minus size={18} aria-hidden="true" />
      </button>

      <span className="mantos-quantity-value" aria-live="polite">
        {value}
      </span>

      <button
        type="button"
        className="mantos-quantity-btn"
        onClick={increase}
        disabled={disabled || value >= max}
        aria-label={`Aumentar ${label}`}
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
