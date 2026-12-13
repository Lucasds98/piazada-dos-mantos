import { useCallback, useEffect, useRef } from "react";

import { subscribeStoreProducts } from "../api/storeProducts";

// Mantém um hook da loja sincronizado com o catálogo compartilhado
// (getStoreProducts). Recebe a função de carga do hook, que aceita
// { force, silent }, e devolve o "reload" do botão "Tentar novamente":
// - reload: força uma nova consulta (com loading) neste hook;
// - quando a recarga forçada termina, os demais hooks inscritos recarregam
//   em silêncio (sem loading), lendo o catálogo novo já em cache, sem nova
//   requisição ao /products.
export default function useStoreCatalogSync(load, { enabled = true } = {}) {
  // Evita que o hook que pediu a recarga também recarregue pelo aviso
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (!enabled) return undefined;

    return subscribeStoreProducts(() => {
      if (!refreshingRef.current) load({ silent: true });
    });
  }, [load, enabled]);

  return useCallback(async () => {
    refreshingRef.current = true;

    try {
      await load({ force: true });
    } finally {
      refreshingRef.current = false;
    }
  }, [load]);
}
