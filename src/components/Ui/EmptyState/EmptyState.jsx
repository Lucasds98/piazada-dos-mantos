import "./EmptyState.css";

export default function EmptyState({
  icon,
  title = "Nada encontrado",
  description,
  action,
  className = "",
}) {
  return (
    <div className={`mantos-empty-state ${className}`}>
      {icon && <div className="mantos-empty-state__icon">{icon}</div>}

      <h2 className="mantos-empty-state__title">{title}</h2>

      {description && (
        <p className="mantos-empty-state__description">{description}</p>
      )}

      {action && <div className="mantos-empty-state__action">{action}</div>}
    </div>
  );
}
