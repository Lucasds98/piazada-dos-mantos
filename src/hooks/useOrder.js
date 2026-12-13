import { useCallback, useEffect, useState } from "react";

import { getOrder } from "../api/orders";

/**
 * Um pedido do usuário autenticado. Com `initialOrder` (ex.: resposta da
 * criação), exibe sem buscar de novo; sem ele, carrega da API.
 */
export default function useOrder(id, initialOrder = null) {
  const [order, setOrder] = useState(initialOrder);
  const [loading, setLoading] = useState(!initialOrder);
  const [error, setError] = useState(null);

  const loadOrder = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      setOrder(await getOrder(id));
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (initialOrder) return;

    loadOrder();
  }, [initialOrder, loadOrder]);

  // setOrder: aplica a resposta do servidor após uma ação (sem refazer o GET)
  return { order, loading, error, reload: loadOrder, setOrder };
}
