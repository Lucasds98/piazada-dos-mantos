import "./entity.css";

export default function EntityStatus({ active }) {
  return (
    <span
      className={`entity-status ${
        active ? "entity-status-active" : "entity-status-inactive"
      }`}
    >
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}
