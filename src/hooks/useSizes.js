import { useCallback, useEffect, useState } from "react";

import { createSize, deleteSize, getSizes, updateSize } from "../api/sizes";
import { toSizePayload } from "../mappers/size.mapper";

// Catálogo global de tamanhos, na ordem cadastrada. Por padrão, somente
// ativos (cadastro de produtos); o admin de tamanhos usa incluirInativos.
export default function useSizes({ incluirInativos = false } = {}) {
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
          .filter((size) => incluirInativos || size.ativo !== false)
          .sort((a, b) => a.ordem - b.ordem)
      );
    } catch (err) {
      console.error(err);

      setError(err);
    } finally {
      setLoading(false);
    }
  }, [incluirInativos]);

  useEffect(() => {
    loadSizes();
  }, [loadSizes]);

  async function saveSize(size) {
    const payload = toSizePayload(size);

    if (size.id) {
      await updateSize(size.id, payload);
    } else {
      await createSize(payload);
    }

    await loadSizes();
  }

  // Só o status: não reenvia (nem normaliza) os demais campos
  async function setSizeActive(id, ativo) {
    await updateSize(id, { ativo });

    await loadSizes();
  }

  async function removeSize(id) {
    await deleteSize(id);

    await loadSizes();
  }

  return {
    sizes,
    loading,
    error,
    reload: loadSizes,
    saveSize,
    setSizeActive,
    removeSize,
  };
}
