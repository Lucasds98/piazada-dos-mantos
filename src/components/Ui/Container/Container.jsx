import "./Container.css";

export default function Container({
  children,
  size = "lg",
  fluid = false,
  className = "",
  style = {},
}) {
  const classes = [
    "mantos-container",
    fluid ? "mantos-container--fluid" : `mantos-container--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} style={style}>
      {children}
    </div>
  );
}
