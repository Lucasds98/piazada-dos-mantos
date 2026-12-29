import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "./PasswordInput.css";

export default function PasswordInput({
  label,
  error,
  helperText,
  fullWidth = false,
  className = "",
  ...props
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div
      className={`mantos-password-wrapper ${
        fullWidth ? "mantos-password-wrapper--full" : ""
      } ${className}`}
    >
      {label && (
        <label className="mantos-password-label" htmlFor={props.id}>
          {label}
        </label>
      )}

      <div
        className={`mantos-password-container ${
          error ? "mantos-password-container--error" : ""
        }`}
      >
        <input
          className="mantos-password-input"
          type={showPassword ? "text" : "password"}
          {...props}
        />

        <button
          type="button"
          className="mantos-password-toggle"
          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
          onClick={() => setShowPassword(!showPassword)}
        >
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>

      {helperText && (
        <small
          className={`mantos-password-helper ${
            error ? "mantos-password-helper--error" : ""
          }`}
        >
          {helperText}
        </small>
      )}
    </div>
  );
}
