import { useCallback, useEffect, useRef, useState } from "react";

import { createStockMovement, getStock } from "../api/stock";
import getApiErrorMessage from "../utils/getApiErrorMessage";

// Mensagem de erro das ações de estoque: regras do backend (400/409) como
// vieram; demais casos genéricos, sem detalhes internos
export function stockActionError(error) {
  const status = error?.response?.status ?? null;

  if (!error?.response) {
    return "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
  }

  if (status === 401) return "Sua sessão expirou. Entre novamente.";
  if (status === 403) return "Você não tem permissão para esta ação.";
  if (status === 404) return "Tamanho não encontrado.";
  if (status >= 500) {
    return "Não foi possível concluir a ação agora. Tente novamente em instantes.";
  }

  return getApiErrorMessage(error, "Não foi possível concluir a ação.");
}

/**
 * Estoque consolidado com os filtros do backend. `move` registra uma
 * movimentação (uma por vez) e recarrega a lista com os dados do servidor.
 */
export default function useStock(filters) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const lockedRef = useRef(false);
  const requestRef = useRef(0);

  const filtersKey = JSON.stringify(filters ?? {});

  // Filtros dos dados na tela: recarregar os mesmos (após uma movimentação)
  // é "refreshing"; filtros novos não são
  const [chaveCarregada, setChaveCarregada] = useState(null);

  const loadStock = useCallback(async () => {
    // Só a resposta da busca mais recente vale
    const request = ++requestRef.current;

    try {
      setLoading(true);
      setError(null);

      const data = await getStock(JSON.parse(filtersKey));

      if (request !== requestRef.current) return;

      setItems(Array.isArray(data?.items) ? data.items : []);
      setTotal(Number.isFinite(data?.total) ? data.total : 0);
      setChaveCarregada(filtersKey);
    } catch (err) {
      console.error(err);

      if (request === requestRef.current) setError(err);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [filtersKey]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const move = useCallback(
    async (variantSizeId, payload) => {
      if (lockedRef.current) return { ignorado: true };

      lockedRef.current = true;
      setSaving(true);

      try {
        const result = await createStockMovement(variantSizeId, payload);

        await loadStock();

        return { result };
      } catch (err) {
        console.error(err);

        return { error: stockActionError(err) };
      } finally {
        lockedRef.current = false;
        setSaving(false);
      }
    },
    [loadStock]
  );

  return {
    items,
    total,
    loading,
    refreshing: loading && chaveCarregada === filtersKey,
    error,
    saving,
    reload: loadStock,
    move,
  };
}
