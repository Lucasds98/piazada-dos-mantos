import "./FormSection.css";

export default function FormSection({
  icon,
  title,
  description,
  children,
  className = "",
}) {
  return (
    <section className={`mantos-form-section ${className}`}>
      {(icon || title || description) && (
        <header className="mantos-form-section-header">
          <div className="mantos-form-section-heading">
            {icon && <div className="mantos-form-section-icon">{icon}</div>}

            <div className="mantos-form-section-text">
              {title && <h2 className="mantos-form-section-title">{title}</h2>}

              {description && (
                <p className="mantos-form-section-description">{description}</p>
              )}
            </div>
          </div>
        </header>
      )}

      <div className="mantos-form-section-content">{children}</div>
    </section>
  );
}
