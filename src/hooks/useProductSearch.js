import { useCallback, useEffect, useMemo, useState } from "react";

import { getStoreProducts } from "../api/storeProducts";
import useStoreCatalogSync from "./useStoreCatalogSync";

import toProductCard, { isPublicProduct } from "../utils/productCard";

export function normalizeSearch(text = "") {
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Texto pesquisável com os campos que GET /products já devolve
function searchableText(product) {
  const league = product.team?.league;

  return normalizeSearch(
    [
      product.nome,
      product.team?.nome,
      league?.nome,
      league?.country?.nome,
      product.category?.nome,
      product.season?.nome,
      product.brand?.nome,
      product.searchKeywords,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

// Busca da loja: GET /products não aceita termo de busca, então os produtos
// visíveis são carregados uma vez e filtrados aqui. Todas as palavras do
// termo precisam aparecer (ex.: "athletico 2026").
export default function useProductSearch(term) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // force: descarta o catálogo em cache (botão "Tentar novamente")
  // silent: atualização vinda de outra seção (useStoreCatalogSync), sem
  // loading; em caso de erro mantém o que já está na tela
  const loadProducts = useCallback(
    async ({ force = false, silent = false } = {}) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }

        const products = await getStoreProducts({ force });

        setItems(
          products.filter(isPublicProduct).map((product) => ({
            card: toProductCard(product),
            text: searchableText(product),
          }))
        );
        setError(null);
      } catch (err) {
        console.error(err);

        if (!silent) setError(err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  // Sem termo não há o que buscar: evita a requisição
  const hasTerm = normalizeSearch(term).length > 0;

  // Sem termo a busca não carregou nada: não precisa acompanhar recargas
  const reload = useStoreCatalogSync(loadProducts, { enabled: hasTerm });

  useEffect(() => {
    if (hasTerm) loadProducts();
  }, [hasTerm, loadProducts]);

  const results = useMemo(() => {
    const words = normalizeSearch(term).split(/\s+/).filter(Boolean);

    if (!words.length) return [];

    return items
      .filter((item) => words.every((word) => item.text.includes(word)))
      .map((item) => item.card);
  }, [items, term]);

  return {
    results,
    loading,
    error,
    reload,
  };
}
