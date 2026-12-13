import "./Button.css";

export default function Button({
  children,
  variant = "contained",
  color = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  startIcon,
  endIcon,
  className = "",
  type = "button",
  onClick,
  ...props
}) {
  const classes = [
    "ui-button",
    `ui-button--${variant}`,
    `ui-button--${color}`,
    `ui-button--${size}`,
    fullWidth && "ui-button--full",
    loading && "ui-button--loading",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      onClick={onClick}
      {...props}
    >
      <span className="ui-button__content">
        {loading ? (
          <>
            <span className="ui-button__spinner" />
            <span>Carregando...</span>
          </>
        ) : (
          <>
            {startIcon && <span className="ui-button__icon">{startIcon}</span>}

            <span className="ui-button__label">{children}</span>

            {endIcon && <span className="ui-button__icon">{endIcon}</span>}
          </>
        )}
      </span>
    </button>
  );
}
