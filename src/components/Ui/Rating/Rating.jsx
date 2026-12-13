import { Star } from "lucide-react";
import "./Rating.css";

export default function Rating({
  value = 0,
  max = 5,
  size = 18,
  showValue = false,
}) {
  return (
    <div className="mantos-rating">
      {[...Array(max)].map((_, index) => (
        <Star
          key={index}
          size={size}
          className={
            index < value ? "mantos-rating-filled" : "mantos-rating-empty"
          }
          fill={index < value ? "currentColor" : "none"}
        />
      ))}

      {showValue && (
        <span className="mantos-rating-value">{value.toFixed(1)}</span>
      )}
    </div>
  );
}
