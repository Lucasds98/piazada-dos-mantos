import { forwardRef } from "react";

import "./Textarea.css";

const Textarea = forwardRef(
  (
    {
      label,
      error,
      helperText,
      rows = 5,
      fullWidth = false,
      className = "",
      ...props
    },
    ref
  ) => {
    return (
      <div
        className={`mantos-textarea-wrapper ${
          fullWidth ? "mantos-textarea-wrapper--full" : ""
        } ${className}`}
      >
        {label && <label className="mantos-textarea-label">{label}</label>}

        <textarea
          ref={ref}
          rows={rows}
          className={`mantos-textarea ${error ? "mantos-textarea--error" : ""}`}
          {...props}
        />

        {(error || helperText) && (
          <small
            className={`mantos-textarea-helper ${
              error ? "mantos-textarea-helper--error" : ""
            }`}
          >
            {error || helperText}
          </small>
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";

export default Textarea;
