import { useCallback, useEffect, useState } from "react";

import { getStoreProducts } from "../api/storeProducts";
import useStoreCatalogSync from "./useStoreCatalogSync";

import toProductCard, { isPublicProduct } from "../utils/productCard";

// Quantidade de camisas na vitrine da Home
const LIMIT = 6;

function toShowcaseItem(product) {
  const card = toProductCard(product);

  return {
    id: product.id,
    nome: product.nome,
    imagem: card.imagens[0] ?? null,
    teamId: product.team?.id ?? null,
    teamNome: product.team?.nome ?? null,
    categoria: product.category?.nome ?? null,
    temporada: product.season?.nome ?? null,
    lancamento: product.lancamento === true,
  };
}

function newestFirst(a, b) {
  return new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0);
}

// Vitrine da Home a partir de GET /products:
// - "launches": produtos ativos marcados como lançamento no cadastro
//   (Product.lancamento)
// - "catalog": sem lançamentos, as camisas ativas mais recentes do catálogo,
//   exibidas sem o selo de lançamento
// Somente produtos com imagem entram na vitrine.
export default function useLaunches() {
  const [items, setItems] = useState([]);
  const [mode, setMode] = useState("launches");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // force: descarta o catálogo em cache (botão "Tentar novamente")
  // silent: atualização vinda de outra seção (useStoreCatalogSync), sem
  // loading; em caso de erro mantém o que já está na tela
  const loadLaunches = useCallback(
    async ({ force = false, silent = false } = {}) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }

        const products = await getStoreProducts({ force });

        const available = products
          .filter(isPublicProduct)
          .sort(newestFirst)
          .map(toShowcaseItem)
          .filter((item) => item.imagem);

        const launches = available.filter((item) => item.lancamento);

        setMode(launches.length ? "launches" : "catalog");
        setItems((launches.length ? launches : available).slice(0, LIMIT));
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

  const reload = useStoreCatalogSync(loadLaunches);

  useEffect(() => {
    loadLaunches();
  }, [loadLaunches]);

  return {
    items,
    mode,
    loading,
    error,
    reload,
  };
}
