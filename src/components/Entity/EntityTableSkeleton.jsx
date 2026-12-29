import { Skeleton, SkeletonRegion } from "../Ui";

import "./entity.css";

// Larguras alternadas para as linhas não parecerem uma grade uniforme
const LARGURAS = ["72%", "54%", "64%", "46%", "80%", "58%"];

/**
 * Tabela em carregamento com o mesmo cabeçalho e as mesmas colunas da
 * EntityTable: o layout não "pula" quando os dados chegam.
 */
export default function EntityTableSkeleton({
  columns = [],
  rows = 8,
  label = "Carregando...",
}) {
  return (
    <SkeletonRegion label={label} className="entity-table-skeleton">
      <div className="entity-table-wrapper">
        <table className="entity-table entity-table--skeleton">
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

              <th style={{ width: 120, textAlign: "center" }}>Ações</th>
            </tr>
          </thead>

          <tbody>
            {Array.from({ length: rows }, (_, linha) => (
              <tr key={linha} data-testid="entity-skeleton-row">
                {columns.map((column, coluna) => (
                  <td
                    key={column.key}
                    style={{ textAlign: column.align || "left" }}
                  >
                    {column.type === "status" ? (
                      <Skeleton
                        className="entity-skeleton-status"
                        width={72}
                        height={22}
                        radius={999}
                      />
                    ) : (
                      <Skeleton
                        width={LARGURAS[(linha + coluna) % LARGURAS.length]}
                      />
                    )}
                  </td>
                ))}

                <td>
                  <div className="entity-actions">
                    <Skeleton width={36} height={36} radius={8} />
                    <Skeleton width={36} height={36} radius={8} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SkeletonRegion>
  );
}
