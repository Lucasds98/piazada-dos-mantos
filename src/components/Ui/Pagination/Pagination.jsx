import { ChevronLeft, ChevronRight } from "lucide-react";
import "./Pagination.css";

export default function Pagination({
  page = 1,
  totalPages = 1,
  onChange,
  siblingCount = 1,
  className = "",
}) {
  if (totalPages <= 1) return null;

  const pages = [];

  const start = Math.max(1, page - siblingCount);
  const end = Math.min(totalPages, page + siblingCount);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  return (
    <nav className={`mantos-pagination ${className}`} aria-label="Paginação">
      <button
        type="button"
        className="mantos-pagination-btn"
        aria-label="Página anterior"
        disabled={page === 1}
        onClick={() => onChange?.(page - 1)}
      >
        <ChevronLeft size={18} />
      </button>

      {start > 1 && (
        <>
          <button
            className="mantos-pagination-page"
            onClick={() => onChange?.(1)}
          >
            1
          </button>

          {start > 2 && <span className="mantos-pagination-dots">...</span>}
        </>
      )}

      {pages.map((number) => (
        <button
          type="button"
          key={number}
          aria-current={page === number ? "page" : undefined}
          onClick={() => onChange?.(number)}
          className={`mantos-pagination-page ${
            page === number ? "mantos-pagination-page--active" : ""
          }`}
        >
          {number}
        </button>
      ))}

      {end < totalPages && (
        <>
          {end < totalPages - 1 && (
            <span className="mantos-pagination-dots">...</span>
          )}

          <button
            className="mantos-pagination-page"
            onClick={() => onChange?.(totalPages)}
          >
            {totalPages}
          </button>
        </>
      )}

      <button
        type="button"
        className="mantos-pagination-btn"
        aria-label="Próxima página"
        disabled={page === totalPages}
        onClick={() => onChange?.(page + 1)}
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}
