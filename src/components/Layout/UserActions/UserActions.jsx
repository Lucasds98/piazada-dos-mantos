import "./UserActions.css";

import { FiHeart, FiUser, FiShoppingCart } from "react-icons/fi";

export default function UserActions() {
  return (
    <div className="user-actions">
      <button className="action-button">
        <FiHeart />

        <div>
          <span>Favoritos</span>
        </div>
      </button>

      <button className="action-button">
        <FiUser />

        <div>
          <small>Entrar</small>

          <span>ou cadastrar-se</span>
        </div>
      </button>

      <button className="action-button cart-button">
        <FiShoppingCart />

        <div>
          <small>Carrinho</small>

          <span>R$ 0,00</span>
        </div>

        <div className="cart-badge">0</div>
      </button>
    </div>
  );
}
