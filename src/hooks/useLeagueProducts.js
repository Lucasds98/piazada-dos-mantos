import { useCallback, useEffect, useRef, useState } from "react";

import { getStoreProducts } from "../api/storeProducts";
import useStoreCatalogSync from "./useStoreCatalogSync";
import { getCountries } from "../api/countries";
import { getLeagues } from "../api/leagues";

import toProductCard, {
  isAvailable,
  isPublicProduct,
} from "../utils/productCard";

// Agrupa os cards por time, em ordem alfabética
function groupByTeam(products) {
  const groups = new Map();

  products.forEach((product) => {
    const team = product.team;

    if (!groups.has(team.id)) {
      groups.set(team.id, { team, products: [] });
    }

    groups.get(team.id).products.push(toProductCard(product));
  });

  return [...groups.values()].sort((a, b) =>
    a.team.nome.localeCompare(b.team.nome, "pt-BR")
  );
}

// Produtos dos times de uma liga (/futebol/:pais/:liga) ou de um país
// (/futebol/:pais), no mesmo recorte da árvore do menu (useNavigation):
// o país é o do time (Team.countryId) e a liga, Team.leagueId. Não tem
// relação com a categoria do produto. GET /products não filtra por liga ou
// país, então a lista é filtrada aqui. "notFound" indica slug inexistente.
export default function useLeagueProducts(pais, liga) {
  const [groups, setGroups] = useState([]);
  const [title, setTitle] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Ignora respostas de uma URL anterior quando ela muda durante a carga
  const requestRef = useRef(0);

  // force: descarta o catálogo em cache (botão "Tentar novamente")
  const loadLeagueProducts = useCallback(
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
          setGroups([]);
          setTitle("");
        }

        const [products, countries, leagues] = await Promise.all([
          getStoreProducts({ force }),
          getCountries(),
          liga ? getLeagues() : [],
        ]);

        if (!isCurrent()) return;

        const country = countries.find(
          (item) => item.slug === pais && isAvailable(item)
        );

        // A liga precisa pertencer ao país da URL
        // (/futebol/brasil/premier-league não existe)
        const league =
          liga && country
            ? leagues.find(
                (item) =>
                  item.slug === liga &&
                  item.countryId === country.id &&
                  isAvailable(item)
              )
            : null;

        if (!country || (liga && !league)) {
          setError(null);
          setNotFound(true);
          setGroups([]);
          setTitle("");
          return;
        }

        setError(null);
        setNotFound(false);
        setTitle(league ? league.nome : country.nome);
        setGroups(
          groupByTeam(
            products.filter(
              (product) =>
                isPublicProduct(product) &&
                isAvailable(product.team) &&
                product.team.countryId === country.id &&
                (!league || product.team.leagueId === league.id)
            )
          )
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
    [pais, liga]
  );

  const reload = useStoreCatalogSync(loadLeagueProducts);

  useEffect(() => {
    loadLeagueProducts();
  }, [loadLeagueProducts]);

  return {
    groups,
    title,
    notFound,
    loading,
    error,
    reload,
  };
}
