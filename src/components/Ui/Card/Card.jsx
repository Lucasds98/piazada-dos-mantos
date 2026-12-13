import "./Card.css";

function Card({
  children,
  className = "",
  hover = false,
  clickable = false,
  padding = "md",
  ...props
}) {
  const classes = [
    "mantos-card",
    `mantos-card--${padding}`,
    hover && "mantos-card--hover",
    clickable && "mantos-card--clickable",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
}

function Header({ children, className = "" }) {
  return <div className={`mantos-card-header ${className}`}>{children}</div>;
}

function Content({ children, className = "" }) {
  return <div className={`mantos-card-content ${className}`}>{children}</div>;
}

function Actions({ children, className = "" }) {
  return <div className={`mantos-card-actions ${className}`}>{children}</div>;
}

function Footer({ children, className = "" }) {
  return <div className={`mantos-card-footer ${className}`}>{children}</div>;
}

Card.Header = Header;
Card.Content = Content;
Card.Actions = Actions;
Card.Footer = Footer;

export default Card;
