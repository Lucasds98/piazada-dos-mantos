import { useCallback, useEffect, useRef, useState } from "react";

import { getOrders } from "../api/orders";

/**
 * Pedidos do usuário autenticado, na ordem devolvida pelo backend
 * (mais recentes primeiro). Sem `params`, lista completa (área do cliente).
 * Com `params` ({ pagina, porPagina, status, etapa, busca }), filtros e
 * paginação são feitos no backend, que devolve também `pagina`,
 * `totalPaginas` e as opções dos filtros.
 */
export default function useOrders(params) {
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [filtros, setFiltros] = useState(null);
  // ADMIN: pedidos cujo pagamento exige tratamento manual (todos, sem filtro)
  const [atencaoPagamentoTotal, setAtencaoPagamentoTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Mesma consulta = mesma chave (o objeto params muda a cada render)
  const chave = params ? JSON.stringify(params) : "";

  // Respostas fora de ordem (ex.: busca digitada rápido) são descartadas;
  // recarregar a mesma consulta dos dados na tela é "refreshing"
  const ultimaRequisicao = useRef(0);
  const [chaveCarregada, setChaveCarregada] = useState(null);

  const loadOrders = useCallback(async () => {
    const requisicao = ++ultimaRequisicao.current;

    try {
      setLoading(true);
      setError(null);

      const data = await getOrders(chave ? JSON.parse(chave) : undefined);

      if (requisicao !== ultimaRequisicao.current) return;

      const items = Array.isArray(data?.items) ? data.items : [];

      setOrders(items);
      setTotal(Number.isFinite(data?.total) ? data.total : items.length);
      setPagina(Number.isFinite(data?.pagina) ? data.pagina : 1);
      setTotalPaginas(
        Number.isFinite(data?.totalPaginas) ? data.totalPaginas : 1
      );
      if (data?.filtros) setFiltros(data.filtros);
      setAtencaoPagamentoTotal(
        Number.isFinite(data?.atencaoPagamentoTotal)
          ? data.atencaoPagamentoTotal
          : 0
      );
      setChaveCarregada(chave);
    } catch (err) {
      if (requisicao !== ultimaRequisicao.current) return;

      console.error(err);

      setError(err);
    } finally {
      if (requisicao === ultimaRequisicao.current) setLoading(false);
    }
  }, [chave]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return {
    orders,
    total,
    pagina,
    totalPaginas,
    filtros,
    atencaoPagamentoTotal,
    loading,
    refreshing: loading && chaveCarregada === chave,
    error,
    reload: loadOrders,
  };
}
