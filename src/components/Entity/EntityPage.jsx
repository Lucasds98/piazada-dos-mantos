import { Button, Card } from "../Ui";

import EntitySearch from "./EntitySearch";
import EntityTable from "./EntityTable";

import "./entity.css";

export default function EntityPage({
  title,
  subtitle,
  buttonLabel,

  search,
  setSearch,
  searchPlaceholder,

  columns,
  rows,
  loading,

  onCreate,
  onEdit,
  onDelete,

  // Opcionais (telas paginadas): filtros extras na barra, conteúdo no lugar
  // da tabela (ex.: erro ou lista vazia) e rodapé (paginação).
  filters,
  content,
  footer,
}) {
  return (
    <Card>
      <Card.Content>
        <div className="entity-title">
          <h1>{title}</h1>

          <p>{subtitle}</p>
        </div>

        <div
          className={`entity-toolbar ${filters ? "entity-toolbar--filtros" : ""}`}
        >
          <EntitySearch
            className="entity-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
          />

          {filters}

          <Button className="entity-create-button" onClick={onCreate}>
            {buttonLabel}
          </Button>
        </div>

        {content ?? (
          <EntityTable
            columns={columns}
            rows={rows}
            loading={loading}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        )}

        {footer}
      </Card.Content>
    </Card>
  );
}
