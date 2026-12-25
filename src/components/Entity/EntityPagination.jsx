import { Pagination } from "../Ui";

import "./entity.css";

export const ENTITY_PAGE_SIZES = [10, 20, 50];

/**
 * Rodapé das listagens do admin: "Mostrando 1–10 de 20 times", quantidade por
 * página, página atual e navegação. Serve tanto para paginação no backend
 * quanto no navegador (recebe só números).
 */
export default function EntityPagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  onLimitChange,
  itemLabel = { singular: "registro", plural: "registros" },
  pageSizes = ENTITY_PAGE_SIZES,
}) {
  const atual = Math.min(Math.max(1, page), Math.max(1, totalPages));
  const inicio = total === 0 ? 0 : (atual - 1) * limit + 1;
  const fim = Math.min(atual * limit, total);
  const nome = total === 1 ? itemLabel.singular : itemLabel.plural;

  return (
    <div className="entity-pagination">
      <p className="entity-pagination-resumo" aria-live="polite">
        Mostrando {inicio}–{fim} de {total} {nome}
      </p>

      <div className="entity-pagination-controles">
        <label className="entity-pagination-limite">
          <span>Por página</span>

          {/* select nativo: o Ui/Select sempre inclui uma opção vazia */}
          <select
            className="entity-pagination-select"
            value={limit}
            onChange={(event) => onLimitChange(Number(event.target.value))}
          >
            {pageSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <span className="entity-pagination-pagina">
          Página {atual} de {Math.max(1, totalPages)}
        </span>

        <Pagination
          page={atual}
          totalPages={Math.max(1, totalPages)}
          onChange={onPageChange}
        />
      </div>
    </div>
  );
}
