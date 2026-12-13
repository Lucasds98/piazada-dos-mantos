import "./Switch.css";

export default function Switch({
  checked = false,
  onChange,
  disabled = false,
  label,
  className = "",
  ...props
}) {
  return (
    <label className={`mantos-switch ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        {...props}
      />

      <span className="mantos-switch__slider"></span>

      {label && <span className="mantos-switch__label">{label}</span>}
    </label>
  );
}
