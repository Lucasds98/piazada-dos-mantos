import "./FormGrid.css";

export default function FormGrid({ children, columns = 2, className = "" }) {
  return (
    <div
      className={`mantos-form-grid ${className}`}
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      }}
    >
      {children}
    </div>
  );
}
