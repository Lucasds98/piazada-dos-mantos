import "./Divider.css";

export default function Divider({
  orientation = "horizontal",
  color = "default",
  spacing = "md",
  className = "",
}) {
  const classes = [
    "mantos-divider",
    `mantos-divider--${orientation}`,
    `mantos-divider--${color}`,
    `mantos-divider--${spacing}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <div className={classes} />;
}
