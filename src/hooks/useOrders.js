import { useCallback, useEffect, useState } from "react";

import { getOrders } from "../api/orders";

/**
 * Pedidos do usuário autenticado, na ordem devolvida pelo backend
 * (mais recentes primeiro). Sem paginação: o endpoint não a expõe.
 */
export default function useOrders() {
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getOrders();

      const items = Array.isArray(data?.items) ? data.items : [];

      setOrders(items);
      setTotal(Number.isFinite(data?.total) ? data.total : items.length);
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return { orders, total, loading, error, reload: loadOrders };
}
