import "./Chip.css";

export default function Chip({
  children,
  variant = "filled",
  color = "default",
  size = "md",
  selected = false,
  clickable = false,
  startIcon,
  endIcon,
  className = "",
  onClick,
}) {
  const classes = [
    "mantos-chip",
    `mantos-chip--${variant}`,
    `mantos-chip--${color}`,
    `mantos-chip--${size}`,
    selected ? "mantos-chip--selected" : "",
    clickable ? "mantos-chip--clickable" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} onClick={onClick}>
      {startIcon && <span className="mantos-chip__icon">{startIcon}</span>}

      <span>{children}</span>

      {endIcon && <span className="mantos-chip__icon">{endIcon}</span>}
    </div>
  );
}
