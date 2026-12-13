import { useCallback, useEffect, useRef, useState } from "react";

import { getStoreProducts } from "../api/storeProducts";
import useStoreCatalogSync from "./useStoreCatalogSync";
import { getBrands } from "../api/brands";

import toProductCard, {
  isAvailable,
  isPublicProduct,
} from "../utils/productCard";

// Produtos da loja para /marca/:slug (Product.brand). GET /products não
// filtra por marca, então a lista é filtrada aqui. "notFound" indica slug
// sem marca ativa.
export default function useBrandProducts(slug) {
  const [items, setItems] = useState([]);
  const [brand, setBrand] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Ignora respostas de um slug anterior quando a URL muda durante a carga
  const requestRef = useRef(0);

  // force: descarta o catálogo em cache (botão "Tentar novamente")
  const loadBrandProducts = useCallback(
    // silent: atualização vinda de outra seção (useStoreCatalogSync), sem
    // loading; em caso de erro mantém o que já está na tela
    async ({ force = false, silent = false } = {}) => {
      const request = ++requestRef.current;
      const isCurrent = () => request === requestRef.current;

      try {
        if (!silent) {
          setLoading(true);
          setError(null);
          setNotFound(false);
          setItems([]);
          setBrand(null);
        }

        const [products, brands] = await Promise.all([
          getStoreProducts({ force }),
          getBrands(),
        ]);

        if (!isCurrent()) return;

        const found = brands.find(
          (item) => item.slug === slug && isAvailable(item)
        );

        if (!found) {
          setError(null);
          setNotFound(true);
          setItems([]);
          setBrand(null);
          return;
        }

        setError(null);
        setNotFound(false);
        setBrand(found);
        setItems(
          products
            .filter(
              (product) =>
                isPublicProduct(product) && product.brand?.id === found.id
            )
            .map(toProductCard)
        );
      } catch (err) {
        console.error(err);

        if (isCurrent() && !silent) setError(err);
      } finally {
        // Uma carga silenciosa pode substituir uma carga em andamento: quem
        // for a carga atual encerra o loading
        if (isCurrent()) setLoading(false);
      }
    },
    [slug]
  );

  const reload = useStoreCatalogSync(loadBrandProducts);

  useEffect(() => {
    loadBrandProducts();
  }, [loadBrandProducts]);

  return {
    items,
    brand,
    notFound,
    loading,
    error,
    reload,
  };
}
