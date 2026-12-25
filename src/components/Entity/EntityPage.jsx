import { Button, Card, EmptyState } from "../Ui";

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
  refreshing,
  loadingLabel,
  skeletonRows,

  // Falha ao carregar: mensagem e "Tentar novamente" (não é lista vazia)
  error,
  errorTitle = "Não foi possível carregar os registros.",
  onRetry,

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

        {error ? (
          <EmptyState
            title={errorTitle}
            description="Verifique sua conexão e tente novamente."
            action={
              onRetry ? (
                <Button onClick={onRetry}>Tentar novamente</Button>
              ) : null
            }
          />
        ) : (
          (content ?? (
            <EntityTable
              columns={columns}
              rows={rows}
              loading={loading}
              refreshing={refreshing}
              loadingLabel={loadingLabel}
              skeletonRows={skeletonRows}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))
        )}

        {footer}
      </Card.Content>
    </Card>
  );
}
