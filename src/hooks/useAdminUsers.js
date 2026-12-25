import { useCallback, useEffect, useRef, useState } from "react";

import { getAdminUsers } from "../api/adminUsers";

/**
 * Página de usuários do admin (paginação, busca e filtros no backend).
 * Recarrega sempre que os filtros mudam; respostas fora de ordem (ex.:
 * digitação rápida na busca) são descartadas.
 */
export default function useAdminUsers({
  page,
  limit,
  busca,
  perfil,
  situacao,
}) {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const ultimaRequisicao = useRef(0);

  // Parâmetros dos dados na tela: recarregar os mesmos é "refreshing"
  const chave = JSON.stringify([page, limit, busca, perfil, situacao]);
  const [chaveCarregada, setChaveCarregada] = useState(null);

  const loadUsers = useCallback(async () => {
    const requisicao = ++ultimaRequisicao.current;

    try {
      setLoading(true);
      setError(null);

      const data = await getAdminUsers({
        page,
        limit,
        busca,
        perfil,
        situacao,
      });

      if (requisicao !== ultimaRequisicao.current) return;

      setUsers(Array.isArray(data?.items) ? data.items : []);
      setTotal(data?.total ?? 0);
      setTotalPages(data?.totalPages ?? 1);
      setChaveCarregada(chave);
    } catch (err) {
      if (requisicao !== ultimaRequisicao.current) return;

      console.error(err);

      setError(err);
    } finally {
      if (requisicao === ultimaRequisicao.current) setLoading(false);
    }
  }, [page, limit, busca, perfil, situacao, chave]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  return {
    users,
    total,
    totalPages,
    loading,
    refreshing: loading && chaveCarregada === chave,
    error,
    reload: loadUsers,
  };
}
