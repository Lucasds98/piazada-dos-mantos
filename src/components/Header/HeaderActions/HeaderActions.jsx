import { Heart, ShoppingCart, User } from "lucide-react";
import { Link } from "react-router-dom";

import HeaderUserMenu from "../HeaderUserMenu/HeaderUserMenu";
import useAuth from "../../../hooks/useAuth";
import useCart from "../../../hooks/useCart";
import useFavorites from "../../../hooks/useFavorites";

import "./HeaderActions.css";

import Badge from "../../Ui/Badge/Badge";

export default function HeaderActions() {
  const { quantidadeTotal, openDrawer } = useCart();
  const { favorites } = useFavorites();
  const { user } = useAuth();

  const cartCount = quantidadeTotal;
  const favoriteCount = favorites?.length ?? 0;

  return (
    <div className="mantos-header-actions">
      {/* Um único elemento interativo por ação (link ou botão), com o ícone
          direto dentro: o IconButton gera um <button> e não pode ficar
          dentro de <a> nem de outro <button> */}
      <Link
        to="/favoritos"
        className="mantos-action mantos-action-link mantos-action-icon"
        aria-label="Favoritos"
        title="Favoritos"
      >
        <Heart size={22} aria-hidden="true" />

        {favoriteCount > 0 && <Badge>{favoriteCount}</Badge>}
      </Link>

      <div className="mantos-action">
        {user ? (
          <HeaderUserMenu />
        ) : (
          <Link
            to="/login"
            className="mantos-action-link mantos-action-icon"
            aria-label="Entrar"
            title="Entrar"
          >
            <User size={22} aria-hidden="true" />
          </Link>
        )}
      </div>

      <button
        type="button"
        className="mantos-action mantos-cart-button mantos-action-icon"
        aria-label="Carrinho"
        title="Carrinho"
        onClick={openDrawer}
      >
        <ShoppingCart size={22} aria-hidden="true" />

        {cartCount > 0 && <Badge>{cartCount}</Badge>}
      </button>
    </div>
  );
}
