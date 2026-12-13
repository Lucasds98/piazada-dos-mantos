import "./Tooltip.css";

export default function Tooltip({
  children,
  title,
  placement = "top",
  className = "",
}) {
  return (
    <div className={`mantos-tooltip-wrapper ${className}`}>
      {children}

      <span className={`mantos-tooltip mantos-tooltip--${placement}`}>
        {title}
      </span>
    </div>
  );
}
