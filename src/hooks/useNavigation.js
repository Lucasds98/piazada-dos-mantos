import { useCallback, useEffect, useState } from "react";

import { getSports } from "../api/sports";
import { getTeams } from "../api/teams";
import {
  getStoreProducts,
  STORE_PRODUCTS_TTL,
  subscribeStoreProducts,
} from "../api/storeProducts";

import { isAvailable, isPublicProduct } from "../utils/productCard";

function byLabel(a, b) {
  return a.label.localeCompare(b.label, "pt-BR");
}

function sortTree(items) {
  return items
    .map((item) => ({
      ...item,
      children: item.children ? sortTree(item.children) : undefined,
    }))
    .sort(byLabel);
}

// Monta a árvore Esporte → País → Liga → Time no formato
// { id, label, path, children } esperado por MenuItem e MobileMenuItem.
// País e liga também têm "listPath", a listagem de todos os produtos dos
// seus times, usada pelo Sidebar e pelo menu mobile ao clicar no nome
// ("path" fica só nos times, que são as folhas da árvore).
// Limitação: as rotas da loja existem só para /futebol/... (App.jsx), mas
// os caminhos usam o slug do esporte. Ver docs/arquitetura.md.
// Entram somente times com ao menos um produto visível na loja; países e
// ligas sem esses times ficam de fora.
function buildNavigation(sports, teams, products) {
  const tree = [];

  const teamsWithProducts = new Set(
    products.filter(isPublicProduct).map((product) => product.team?.id)
  );

  sports.filter(isAvailable).forEach((sport) => {
    const countries = [];

    teams
      .filter(
        (team) =>
          isAvailable(team) &&
          teamsWithProducts.has(team.id) &&
          isAvailable(team.league) &&
          isAvailable(team.country) &&
          team.league.sportId === sport.id
      )
      .forEach((team) => {
        const { country, league } = team;

        let countryItem = countries.find(
          (item) => item.id === `country-${sport.id}-${country.id}`
        );

        if (!countryItem) {
          countryItem = {
            id: `country-${sport.id}-${country.id}`,
            label: country.nome,
            listPath: `/${sport.slug}/${country.slug}`,
            children: [],
          };

          countries.push(countryItem);
        }

        let leagueItem = countryItem.children.find(
          (item) => item.id === `league-${country.id}-${league.id}`
        );

        if (!leagueItem) {
          leagueItem = {
            id: `league-${country.id}-${league.id}`,
            label: league.nome,
            listPath: `/${sport.slug}/${country.slug}/${league.slug}`,
            children: [],
          };

          countryItem.children.push(leagueItem);
        }

        leagueItem.children.push({
          id: `team-${team.id}`,
          label: team.nome,
          path: `/${sport.slug}/${country.slug}/${league.slug}/${team.slug}`,
        });
      });

    if (countries.length) {
      tree.push({
        id: `sport-${sport.id}`,
        label: sport.nome,
        children: countries,
      });
    }
  });

  return sortTree(tree);
}

// Sidebar, menu desktop e menu mobile montam o hook ao mesmo tempo: a árvore
// é carregada uma vez e compartilhada, com o catálogo da loja
// (getStoreProducts, o mesmo da Home). A árvore vale por STORE_PRODUCTS_TTL;
// depois disso, a próxima montagem monta de novo. Em caso de erro, a próxima
// montagem tenta de novo.
// { promise, expiresAt }: expiresAt fica null enquanto a carga está em andamento
let navigationRequest = null;

function loadNavigationTree() {
  if (
    navigationRequest &&
    (navigationRequest.expiresAt === null ||
      Date.now() < navigationRequest.expiresAt)
  ) {
    return navigationRequest.promise;
  }

  const entry = { promise: null, expiresAt: null };

  entry.promise = Promise.all([getSports(), getTeams(), getStoreProducts()])
    .then(([sports, teams, products]) => {
      entry.expiresAt = Date.now() + STORE_PRODUCTS_TTL;

      return buildNavigation(sports, teams, products);
    })
    .catch((error) => {
      if (navigationRequest === entry) navigationRequest = null;

      throw error;
    });

  navigationRequest = entry;

  return entry.promise;
}

// Recarga forçada do catálogo: descarta a árvore em cache para que os menus
// a montem de novo com o catálogo novo. Registrado ao carregar o módulo,
// antes dos menus, então roda antes dos avisos de cada hook
subscribeStoreProducts(() => {
  navigationRequest = null;
});

// Somente para testes
export function resetNavigationCache() {
  navigationRequest = null;
}

function findPath(items, id) {
  for (const item of items) {
    if (item.id === id) return item.path ?? null;

    const path = item.children ? findPath(item.children, id) : null;

    if (path) return path;
  }

  return null;
}

export default function useNavigation() {
  const [navigation, setNavigation] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function loadNavigation() {
      try {
        const tree = await loadNavigationTree();

        if (!cancelled) setNavigation(tree);
      } catch (err) {
        console.error(err);

        if (!cancelled) setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadNavigation();

    // Recarga forçada do catálogo em outra parte da loja: monta a árvore de
    // novo com o catálogo novo (sem loading; em erro mantém o menu atual)
    const unsubscribe = subscribeStoreProducts(async () => {
      try {
        const tree = await loadNavigationTree();

        if (!cancelled) {
          setNavigation(tree);
          setError(null);
        }
      } catch (err) {
        console.error(err);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Rota da página do time (/esporte/pais/liga/time) a partir dos slugs reais
  const getTeamPath = useCallback(
    (teamId) => findPath(navigation, `team-${teamId}`),
    [navigation]
  );

  return {
    navigation,
    loading,
    error,
    getTeamPath,
  };
}
