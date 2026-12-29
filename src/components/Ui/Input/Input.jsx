import { forwardRef } from "react";

import "./Input.css";

const Input = forwardRef(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      fullWidth = false,
      className = "",
      ...props
    },
    ref
  ) => {
    return (
      <div
        className={`mantos-input-wrapper ${
          fullWidth ? "mantos-input-wrapper--full" : ""
        } ${className}`}
      >
        {label && (
          <label className="mantos-input-label" htmlFor={props.id}>
            {label}
          </label>
        )}

        <div
          className={`mantos-input-container ${
            error ? "mantos-input-container--error" : ""
          }`}
        >
          {leftIcon && (
            <span className="mantos-input-icon mantos-input-icon-left">
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            className={`mantos-input ${
              leftIcon ? "mantos-input--with-left-icon" : ""
            } ${rightIcon ? "mantos-input--with-right-icon" : ""}`}
            {...props}
          />

          {rightIcon && (
            <span className="mantos-input-icon mantos-input-icon-right">
              {rightIcon}
            </span>
          )}
        </div>

        {(error || helperText) && (
          <small
            className={`mantos-input-helper ${
              error ? "mantos-input-helper--error" : ""
            }`}
          >
            {error || helperText}
          </small>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export default Input;
