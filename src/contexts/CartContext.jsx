import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import * as cartApi from "../api/cart";
import getApiErrorMessage from "../utils/getApiErrorMessage";
import { useAuthContext } from "./AuthContext";

const CartContext = createContext(null);

const EMPTY_CART = { id: null, items: [], quantidadeTotal: 0, subtotal: 0 };

/**
 * Carrinho do usuário logado, compartilhado por Header, CartDrawer,
 * Produto e a página /carrinho. O backend é a autoridade (preço, estoque,
 * agrupamento): toda ação chama a API e usa o carrinho devolvido.
 * Visitantes nunca chamam /cart.
 */
export function CartProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuthContext();

  const navigate = useNavigate();
  const location = useLocation();

  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pendingItems, setPendingItems] = useState(() => new Set());
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Descarta respostas de uma sessão anterior (ex.: logout durante a requisição)
  const sessionRef = useRef(0);

  const userId = user?.id ?? null;

  const applyCart = useCallback((session, data) => {
    if (session !== sessionRef.current) return false;

    setCart(data ?? EMPTY_CART);
    setError(null);

    return true;
  }, []);

  const refreshCart = useCallback(async () => {
    const session = sessionRef.current;

    try {
      setLoading(true);

      const data = await cartApi.getCart();

      applyCart(session, data);
    } catch (err) {
      console.error(err);

      if (session === sessionRef.current) setError(err);
    } finally {
      if (session === sessionRef.current) setLoading(false);
    }
  }, [applyCart]);

  // Carrega ao autenticar e limpa ao sair
  useEffect(() => {
    if (authLoading) return;

    sessionRef.current += 1;

    setCart(EMPTY_CART);
    setError(null);
    setPendingItems(new Set());

    if (!userId) {
      setLoading(false);
      setDrawerOpen(false);
      return;
    }

    refreshCart();
  }, [authLoading, userId, refreshCart]);

  function requireLogin() {
    toast("Entre na sua conta para usar o carrinho.");
    setDrawerOpen(false);
    navigate("/login", { state: { from: location } });
  }

  function setItemPending(id, value) {
    setPendingItems((current) => {
      const next = new Set(current);

      if (value) next.add(id);
      else next.delete(id);

      return next;
    });
  }

  /** Executa uma ação na API e aplica o carrinho devolvido. */
  async function run(action, { success, fallback, itemId }) {
    const session = sessionRef.current;

    if (itemId !== undefined) setItemPending(itemId, true);

    setBusy(true);

    try {
      const data = await action();

      // id fixo: uma nova mensagem substitui a anterior (sem empilhar)
      if (applyCart(session, data) && success) {
        toast.success(success, { id: "cart-feedback" });
      }

      return data;
    } catch (err) {
      console.error(err);

      if (session === sessionRef.current) {
        toast.error(getApiErrorMessage(err, fallback), {
          id: "cart-feedback",
        });
      }

      return null;
    } finally {
      setBusy(false);

      if (itemId !== undefined) setItemPending(itemId, false);
    }
  }

  async function addItem(payload) {
    if (!isAuthenticated) {
      requireLogin();
      return null;
    }

    return run(() => cartApi.addCartItem(payload), {
      success: "Produto adicionado ao carrinho.",
      fallback: "Não foi possível adicionar o produto ao carrinho.",
    });
  }

  async function updateItem(id, payload) {
    if (pendingItems.has(id)) return null;

    return run(() => cartApi.updateCartItem(id, payload), {
      success: "Quantidade atualizada.",
      fallback: "Não foi possível atualizar o item.",
      itemId: id,
    });
  }

  async function removeItem(id) {
    if (pendingItems.has(id)) return null;

    return run(() => cartApi.removeCartItem(id), {
      success: "Item removido do carrinho.",
      fallback: "Não foi possível remover o item.",
      itemId: id,
    });
  }

  async function clearCart() {
    return run(() => cartApi.clearCart(), {
      success: "Carrinho esvaziado.",
      fallback: "Não foi possível esvaziar o carrinho.",
    });
  }

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const isItemPending = useCallback(
    (id) => pendingItems.has(id),
    [pendingItems]
  );

  const value = {
    cart,
    items: cart.items ?? [],
    quantidadeTotal: cart.quantidadeTotal ?? 0,
    subtotal: cart.subtotal ?? 0,
    loading,
    error,
    busy,
    isItemPending,
    isAuthenticated,
    drawerOpen,
    openDrawer,
    closeDrawer,
    addItem,
    updateItem,
    removeItem,
    clearCart,
    refreshCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartContext() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCartContext deve ser usado dentro do CartProvider.");
  }

  return context;
}
