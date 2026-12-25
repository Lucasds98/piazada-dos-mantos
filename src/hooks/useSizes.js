import { useCallback, useEffect, useState } from "react";

import { getSizes } from "../api/sizes";

// Catálogo global de tamanhos: somente ativos, na ordem cadastrada
export default function useSizes() {
  const [sizes, setSizes] = useState([]);

  // Começa carregando: sem isso a tela mostraria "nenhum tamanho" (ou ficaria
  // presa em "carregando") antes da resposta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSizes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await getSizes();

      setSizes(
        data
          .filter((size) => size.ativo !== false)
          .sort((a, b) => a.ordem - b.ordem)
      );
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSizes();
  }, [loadSizes]);

  return {
    sizes,
    loading,
    error,
    reload: loadSizes,
  };
}
