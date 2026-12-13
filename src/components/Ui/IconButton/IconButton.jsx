import "./IconButton.css";

export default function IconButton({
  children,
  size = "md",
  variant = "default",
  color = "default",
  rounded = true,
  disabled = false,
  onClick,
  className = "",
  ...props
}) {
  const classes = [
    "mantos-icon-button",
    `mantos-icon-button--${size}`,
    `mantos-icon-button--${variant}`,
    `mantos-icon-button--${color}`,
    rounded ? "mantos-icon-button--rounded" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      className={classes}
      disabled={disabled}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  );
}
