import { useCallback, useEffect, useState } from "react";

import { getSizes } from "../api/sizes";

// Catálogo global de tamanhos: somente ativos, na ordem cadastrada
export default function useSizes() {
  const [sizes, setSizes] = useState([]);

  const [loading, setLoading] = useState(false);

  const loadSizes = useCallback(async () => {
    try {
      setLoading(true);

      const data = await getSizes();

      setSizes(
        data
          .filter((size) => size.ativo !== false)
          .sort((a, b) => a.ordem - b.ordem)
      );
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
    reload: loadSizes,
  };
}
