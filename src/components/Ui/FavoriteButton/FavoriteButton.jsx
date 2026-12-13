import { Heart } from "lucide-react";
import "./FavoriteButton.css";

export default function FavoriteButton({
  active = false,
  onClick,
  disabled = false,
  size = 20,
  className = "",
}) {
  return (
    <button
      type="button"
      className={`mantos-favorite ${
        active ? "mantos-favorite--active" : ""
      } ${className}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      aria-label={active ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      title={active ? "Remover dos favoritos" : "Adicionar aos favoritos"}
    >
      <Heart
        size={size}
        fill={active ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}
