import { useCallback, useEffect, useRef, useState } from "react";

import { getStoreProducts } from "../api/storeProducts";
import useStoreCatalogSync from "./useStoreCatalogSync";
import { getCategories } from "../api/categories";

import toProductCard, {
  isAvailable,
  isPublicProduct,
} from "../utils/productCard";

// Listagens que não são uma categoria do banco
const SHORTCUTS = {
  lancamentos: {
    title: "Lançamentos",
    matches: (product) => product.lancamento === true,
  },
  brasileirao: {
    title: "Brasileirão",
    matches: (product) => product.team?.league?.slug === "brasileirao-serie-a",
  },
};

// Slugs antigos de /categoria que apontam para uma categoria real
const CATEGORY_ALIASES = {
  retros: "camisas-retro",
};

// Resolve o slug da URL em { title, matches } ou null quando não existe:
// atalhos fixos ou categoria ativa de GET /categories (Product.category)
function resolveListing(slug, categories) {
  if (SHORTCUTS[slug]) return SHORTCUTS[slug];

  const categorySlug = CATEGORY_ALIASES[slug] ?? slug;

  const category = categories.find(
    (item) => item.slug === categorySlug && isAvailable(item)
  );

  if (!category) return null;

  return {
    title: category.nome,
    matches: (product) => product.category?.id === category.id,
  };
}

// Produtos da loja para /categoria/:slug. GET /products não filtra por
// categoria, então a lista é filtrada aqui. "notFound" indica slug que não
// corresponde a nenhuma listagem.
export default function useCategoryProducts(slug) {
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Ignora respostas de um slug anterior quando a URL muda durante a carga
  const requestRef = useRef(0);

  // force: descarta o catálogo em cache (botão "Tentar novamente")
  const loadCategoryProducts = useCallback(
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
          setTitle("");
        }

        const needsCategories = !SHORTCUTS[slug];

        const [products, categories] = await Promise.all([
          getStoreProducts({ force }),
          needsCategories ? getCategories() : [],
        ]);

        if (!isCurrent()) return;

        const listing = resolveListing(slug, categories);

        setError(null);

        if (!listing) {
          setNotFound(true);
          setItems([]);
          setTitle("");
          return;
        }

        setNotFound(false);
        setTitle(listing.title);
        setItems(
          products
            .filter(isPublicProduct)
            .filter(listing.matches)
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

  const reload = useStoreCatalogSync(loadCategoryProducts);

  useEffect(() => {
    loadCategoryProducts();
  }, [loadCategoryProducts]);

  return {
    items,
    title,
    notFound,
    loading,
    error,
    reload,
  };
}
