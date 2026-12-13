import { useCallback, useEffect, useState } from "react";

import { getStockMovements } from "../api/stock";

const LIMIT = 20;

/** Histórico de movimentações de um tamanho (paginado, mais recente primeiro). */
export default function useStockMovements(variantSizeId) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(Boolean(variantSizeId));
  const [error, setError] = useState(null);

  const load = useCallback(
    async (pagina) => {
      if (!variantSizeId) return;

      try {
        setLoading(true);
        setError(null);

        const data = await getStockMovements(variantSizeId, {
          page: pagina,
          limit: LIMIT,
        });
        const novos = Array.isArray(data?.items) ? data.items : [];

        setItems((atuais) => (pagina === 1 ? novos : [...atuais, ...novos]));
        setTotal(Number.isFinite(data?.total) ? data.total : 0);
        setPage(pagina);
      } catch (err) {
        console.error(err);

        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [variantSizeId]
  );

  useEffect(() => {
    setItems([]);
    load(1);
  }, [load]);

  const loadMore = useCallback(() => load(page + 1), [load, page]);

  return {
    items,
    total,
    loading,
    error,
    hasMore: items.length < total,
    loadMore,
    reload: () => load(1),
  };
}
