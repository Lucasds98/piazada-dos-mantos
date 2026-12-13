import { FiEdit2, FiTrash2 } from "react-icons/fi";

import EntityStatus from "./EntityStatus";

import "./entity.css";

export default function EntityTable({
  columns = [],
  rows = [],
  loading = false,
  emptyMessage = "Nenhum registro encontrado.",
  onEdit,
  onDelete,
}) {
  if (loading) {
    return <div className="entity-loading">Carregando...</div>;
  }

  if (!rows.length) {
    return <div className="entity-empty">{emptyMessage}</div>;
  }

  return (
    <div className="entity-table-wrapper">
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
                width: 90,
                textAlign: "center",
              }}
            ></th>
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
                    onClick={() => onEdit?.(row)}
                  >
                    <FiEdit2 />
                  </button>

                  <button
                    type="button"
                    className="table-action delete"
                    title="Excluir"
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
