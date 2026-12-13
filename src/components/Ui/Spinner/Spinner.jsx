import "./Spinner.css";

export default function Spinner({
  size = "md",
  color = "primary",
  className = "",
}) {
  const classes = [
    "mantos-spinner",
    `mantos-spinner--${size}`,
    `mantos-spinner--${color}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <span className={classes} aria-hidden="true" />;
}
