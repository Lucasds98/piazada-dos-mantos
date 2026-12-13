import { useState } from "react";
import { ChevronDown } from "lucide-react";
import "./Accordion.css";

export default function Accordion({
  title,
  children,
  defaultOpen = false,
  disabled = false,
  className = "",
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={`mantos-accordion ${
        disabled ? "mantos-accordion--disabled" : ""
      } ${className}`}
    >
      <button
        type="button"
        className="mantos-accordion-header"
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <span>{title}</span>

        <ChevronDown
          size={20}
          className={`mantos-accordion-icon ${
            open ? "mantos-accordion-icon--open" : ""
          }`}
        />
      </button>

      <div
        className={`mantos-accordion-content ${
          open ? "mantos-accordion-content--open" : ""
        }`}
      >
        <div className="mantos-accordion-body">{children}</div>
      </div>
    </div>
  );
}
