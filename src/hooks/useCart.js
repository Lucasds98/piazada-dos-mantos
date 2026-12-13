import { useCartContext } from "../contexts/CartContext";

// Estado compartilhado do carrinho (ver CartProvider)
export default function useCart() {
  return useCartContext();
}
