import { Search, X } from "lucide-react";
import "./SearchInput.css";

export default function SearchInput({
  value = "",
  onChange,
  onSearch,
  onClear,
  placeholder = "Buscar...",
  fullWidth = false,
  className = "",
  ...props
}) {
  function handleKeyDown(event) {
    if (event.key === "Enter") {
      onSearch?.(value);
    }
  }

  function handleClear() {
    if (onClear) {
      onClear();
      return;
    }

    onChange?.({
      target: {
        value: "",
      },
    });
  }

  return (
    <div
      className={`mantos-search ${
        fullWidth ? "mantos-search--full" : ""
      } ${className}`}
    >
      <Search size={20} strokeWidth={2.3} className="mantos-search__icon" />

      <input
        className="mantos-search__input"
        value={value}
        onChange={onChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        {...props}
      />

      {!!value && (
        <button
          type="button"
          className="mantos-search__clear"
          onClick={handleClear}
          aria-label="Limpar busca"
        >
          <X size={17} />
        </button>
      )}
    </div>
  );
}
