import { useCallback, useEffect, useState } from "react";

import { getBrands } from "../api/brands";
import { getStoreProducts } from "../api/storeProducts";
import useStoreCatalogSync from "./useStoreCatalogSync";

import { isAvailable, isPublicProduct } from "../utils/productCard";

// Marcas da vitrine da Home: ativas e com ao menos um produto visível na
// loja (mesma regra de produto das listagens). Somente exibição: o cadastro
// não muda e /marca/:slug continua aceitando marcas ativas sem produtos.
// GET /brands devolve também as inativas/excluídas, usadas pelo admin via
// useBrands.
export default function useStoreBrands() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // force: descarta o catálogo em cache (botão "Tentar novamente")
  // silent: atualização vinda de outra seção (useStoreCatalogSync), sem
  // loading; em caso de erro mantém o que já está na tela
  const loadBrands = useCallback(
    async ({ force = false, silent = false } = {}) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }

        const [brands, products] = await Promise.all([
          getBrands(),
          getStoreProducts({ force }),
        ]);

        const brandsWithProducts = new Set(
          products.filter(isPublicProduct).map((product) => product.brand?.id)
        );

        setItems(
          brands.filter(
            (brand) => isAvailable(brand) && brandsWithProducts.has(brand.id)
          )
        );
        setError(null);
      } catch (err) {
        console.error(err);

        if (!silent) {
          setError(err);
          setItems([]);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  const reload = useStoreCatalogSync(loadBrands);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  return {
    items,
    loading,
    error,
    reload,
  };
}
