import "./Typography.css";

export default function Typography({
  children,
  variant = "body1",
  component,
  color = "default",
  align = "left",
  weight = "normal",
  className = "",
  ...props
}) {
  const Component = component || getComponent(variant);

  const classes = [
    "mantos-typography",
    `mantos-typography--${variant}`,
    `mantos-typography--${color}`,
    `mantos-typography--${align}`,
    `mantos-typography--${weight}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Component className={classes} {...props}>
      {children}
    </Component>
  );
}

function getComponent(variant) {
  switch (variant) {
    case "h1":
      return "h1";
    case "h2":
      return "h2";
    case "h3":
      return "h3";
    case "h4":
      return "h4";
    case "subtitle1":
      return "h5";
    case "subtitle2":
      return "h6";
    case "caption":
      return "span";
    default:
      return "p";
  }
}
