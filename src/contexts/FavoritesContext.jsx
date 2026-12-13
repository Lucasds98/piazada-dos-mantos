import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import * as favoritesApi from "../api/favorites";
import { useAuthContext } from "./AuthContext";

const FavoritesContext = createContext(null);

/**
 * Favoritos do usuário logado, compartilhados por toda a aplicação
 * (Header, ProductCard, Produto e página Favoritos).
 * Visitantes nunca chamam /favorites: o estado fica vazio.
 */
export function FavoritesProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuthContext();

  const navigate = useNavigate();
  const location = useLocation();

  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(() => new Set());

  // Descarta respostas de cargas antigas (ex.: logout no meio da requisição)
  const requestRef = useRef(0);

  const userId = user?.id ?? null;

  const loadFavorites = useCallback(async () => {
    const requestId = ++requestRef.current;

    try {
      setLoading(true);
      setError(null);

      const data = await favoritesApi.getFavorites();

      if (requestId === requestRef.current) {
        setFavorites(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);

      if (requestId === requestRef.current) setError(err);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  // Carrega ao autenticar e limpa ao sair
  useEffect(() => {
    if (authLoading) return;

    if (!userId) {
      requestRef.current += 1;
      setFavorites([]);
      setError(null);
      setLoading(false);
      setPending(new Set());
      return;
    }

    loadFavorites();
  }, [authLoading, userId, loadFavorites]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((favorite) => favorite.productId)),
    [favorites]
  );

  const isFavorite = useCallback(
    (productId) => favoriteIds.has(Number(productId)),
    [favoriteIds]
  );

  const isPending = useCallback(
    (productId) => pending.has(Number(productId)),
    [pending]
  );

  function setProductPending(productId, value) {
    setPending((current) => {
      const next = new Set(current);

      if (value) next.add(productId);
      else next.delete(productId);

      return next;
    });
  }

  // Logout/troca de usuário durante a requisição invalida a resposta
  const isStale = (session) => session !== requestRef.current;

  async function addFavorite(productId) {
    const session = requestRef.current;

    // Atualização otimista; o item definitivo vem da API
    setFavorites((current) => [
      { id: null, productId, createdAt: null, product: null },
      ...current.filter((favorite) => favorite.productId !== productId),
    ]);

    try {
      const { favorite } = await favoritesApi.addFavorite(productId);

      if (isStale(session)) return;

      // Substitui o item otimista (ou o recoloca, se uma recarga o removeu)
      setFavorites((current) => [
        favorite,
        ...current.filter((item) => item.productId !== productId),
      ]);
    } catch (err) {
      console.error(err);

      if (isStale(session)) return;

      setFavorites((current) =>
        current.filter((favorite) => favorite.productId !== productId)
      );

      toast.error("Não foi possível adicionar aos favoritos.");
    }
  }

  async function removeFavorite(productId) {
    const session = requestRef.current;
    const position = favorites.findIndex(
      (favorite) => favorite.productId === productId
    );
    const removed = favorites[position] ?? null;

    setFavorites((current) =>
      current.filter((favorite) => favorite.productId !== productId)
    );

    try {
      await favoritesApi.removeFavorite(productId);
    } catch (err) {
      console.error(err);

      if (isStale(session)) return;

      // Devolve o item na posição original
      if (removed) {
        setFavorites((current) => {
          if (current.some((favorite) => favorite.productId === productId)) {
            return current;
          }

          const next = [...current];

          next.splice(Math.max(0, position), 0, removed);

          return next;
        });
      }

      toast.error("Não foi possível remover dos favoritos.");
    }
  }

  async function toggleFavorite(productId) {
    const id = Number(productId);

    if (!id) return;

    // Visitante: vai para o login (sem chamar a API)
    if (!isAuthenticated) {
      toast("Entre na sua conta para salvar favoritos.");
      navigate("/login", { state: { from: location } });
      return;
    }

    if (pending.has(id)) return;

    setProductPending(id, true);

    try {
      if (favoriteIds.has(id)) await removeFavorite(id);
      else await addFavorite(id);
    } finally {
      setProductPending(id, false);
    }
  }

  const value = {
    favorites,
    count: favorites.length,
    loading,
    error,
    isFavorite,
    isPending,
    toggleFavorite,
    reload: loadFavorites,
  };

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavoritesContext() {
  const context = useContext(FavoritesContext);

  if (!context) {
    throw new Error(
      "useFavoritesContext deve ser usado dentro do FavoritesProvider."
    );
  }

  return context;
}
