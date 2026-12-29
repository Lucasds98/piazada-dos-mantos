import { FiEdit2, FiTrash2 } from "react-icons/fi";

import EntityStatus from "./EntityStatus";
import EntityTableSkeleton from "./EntityTableSkeleton";

import "./entity.css";

export default function EntityTable({
  columns = [],
  rows = [],
  // loading: sem dados para mostrar (1º carregamento, troca de página/filtro)
  // → skeleton. refreshing: recarga dos mesmos dados (após salvar/excluir)
  // → mantém a tabela esmaecida, sem piscar.
  loading = false,
  refreshing = false,
  loadingLabel,
  skeletonRows,
  emptyMessage = "Nenhum registro encontrado.",
  onEdit,
  onDelete,
}) {
  if (loading) {
    return (
      <EntityTableSkeleton
        columns={columns}
        rows={skeletonRows}
        label={loadingLabel}
      />
    );
  }

  if (!rows.length) {
    return <div className="entity-empty">{emptyMessage}</div>;
  }

  return (
    <div
      className={`entity-table-wrapper ${
        refreshing ? "entity-resultado--carregando" : ""
      }`}
      aria-busy={refreshing || undefined}
    >
      <table className="entity-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                style={{
                  width: column.width || "auto",
                  textAlign: column.align || "left",
                }}
              >
                {column.title || column.label}
              </th>
            ))}

            <th
              style={{
                width: 120,
                textAlign: "center",
              }}
            >
              Ações
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  style={{
                    textAlign: column.align || "left",
                  }}
                >
                  {renderCell(row, column)}
                </td>
              ))}

              <td>
                <div className="entity-actions">
                  <button
                    type="button"
                    className="table-action edit"
                    title="Editar"
                    aria-label="Editar"
                    onClick={() => onEdit?.(row)}
                  >
                    <FiEdit2 />
                  </button>

                  <button
                    type="button"
                    className="table-action delete"
                    title="Excluir"
                    aria-label="Excluir"
                    onClick={() => onDelete?.(row)}
                  >
                    <FiTrash2 />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderCell(row, column) {
  const value = getNestedValue(row, column.key);

  switch (column.type) {
    case "status":
      return <EntityStatus active={Boolean(value)} />;

    case "custom":
      return column.render(row);

    default:
      return value ?? "-";
  }
}

function getNestedValue(obj, path) {
  if (!path) return undefined;

  return path.split(".").reduce((acc, key) => acc?.[key], obj);
}
