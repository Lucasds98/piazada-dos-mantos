import "./Badge.css";

export default function Badge({
  children,
  color = "primary",
  variant = "filled",
  size = "md",
  className = "",
}) {
  const classes = [
    "mantos-badge",
    `mantos-badge--${color}`,
    `mantos-badge--${variant}`,
    `mantos-badge--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <span className={classes}>{children}</span>;
}
