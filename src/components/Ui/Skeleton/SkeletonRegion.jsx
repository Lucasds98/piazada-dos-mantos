import "./Skeleton.css";

/**
 * Área em carregamento: anuncia o texto para leitores de tela (role=status)
 * e mostra os blocos <Skeleton> recebidos, que são apenas decorativos.
 */
export default function SkeletonRegion({
  label = "Carregando...",
  className = "",
  children,
}) {
  return (
    <div
      className={`mantos-skeleton-region ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="mantos-skeleton-region__label">{label}</span>

      {children}
    </div>
  );
}
