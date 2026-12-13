import { useFavoritesContext } from "../contexts/FavoritesContext";

// Estado compartilhado de favoritos (ver FavoritesProvider)
export default function useFavorites() {
  return useFavoritesContext();
}
