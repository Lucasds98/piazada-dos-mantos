import { useEffect, useRef } from "react";
import { X, ShoppingCart, Trash2, Plus, Minus } from "lucide-react";
import { Link } from "react-router-dom";

import useCart from "../../hooks/useCart";
import {
  formatMoney,
  getCartItemImage,
  getCartItemLimit,
  getCartItemNotice,
  getCartItemWarning,
  getPersonalizationLabel,
  getVariantLabel,
  handleCartImageError,
} from "../../utils/cartItem";
import { saleModeLabel } from "../../utils/saleMode";

import "./CartDrawer.css";

const MAX_QUANTIDADE = 99;

export default function CartDrawer() {
  const {
    items,
    quantidadeTotal,
    subtotal,
    loading,
    isAuthenticated,
    isItemPending,
    drawerOpen,
    closeDrawer,
    updateItem,
    removeItem,
  } = useCart();

  const closeRef = useRef(null);

  // Esc fecha; o foco vai para o botão de fechar ao abrir
  useEffect(() => {
    if (!drawerOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") closeDrawer();
    }

    document.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus();

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  return (
    <>
      <div className="cart-drawer-overlay" onClick={closeDrawer} />

      <aside
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
      >
        <header className="cart-drawer-header">
          <h2 id="cart-drawer-title">
            Meu Carrinho
            {quantidadeTotal > 0 && (
              <span className="cart-drawer-count">
                {quantidadeTotal === 1 ? "1 item" : `${quantidadeTotal} itens`}
              </span>
            )}
          </h2>

          <button
            ref={closeRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Fechar carrinho"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </header>

        <div className="cart-drawer-content">
          {!isAuthenticated ? (
            <div className="cart-empty">
              <ShoppingCart size={56} aria-hidden="true" />

              <h3>Entre para ver seu carrinho</h3>

              <p>Faça login para adicionar camisas e acompanhar sua compra.</p>

              <Link
                to="/login"
                className="cart-button primary cart-empty-action"
                onClick={closeDrawer}
              >
                Entrar
              </Link>
            </div>
          ) : loading && items.length === 0 ? (
            <div className="cart-empty">
              <p>Carregando seu carrinho...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="cart-empty">
              <ShoppingCart size={56} aria-hidden="true" />

              <h3>Seu carrinho está vazio</h3>

              <p>Adicione algumas camisas para começar suas compras.</p>
            </div>
          ) : (
            items.map((item) => {
              const image = getCartItemImage(item);
              const pending = isItemPending(item.id);
              const warning = getCartItemWarning(item, items);
              const notice = getCartItemNotice(item, items);
              const personalizacao = getPersonalizationLabel(item);
              const nome = item.product?.nome ?? "Produto indisponível";
              const limite = getCartItemLimit(
                item,
                Number.POSITIVE_INFINITY,
                items
              );

              return (
                <div
                  key={item.id}
                  className={`cart-item ${pending ? "is-pending" : ""}`}
                >
                  {image.src ? (
                    <img
                      src={image.src}
                      alt={nome}
                      loading="lazy"
                      onError={(event) =>
                        handleCartImageError(event, image.fallback)
                      }
                    />
                  ) : (
                    <div className="cart-item-placeholder" aria-hidden="true" />
                  )}

                  <div className="cart-item-info">
                    {item.productId ? (
                      <Link
                        to={`/produto/${item.productId}`}
                        className="cart-item-name"
                        onClick={closeDrawer}
                      >
                        <strong>{nome}</strong>
                      </Link>
                    ) : (
                      <strong>{nome}</strong>
                    )}

                    <span>
                      {getVariantLabel(item.variant)} · Tam.{" "}
                      {item.tamanho?.nome}
                    </span>

                    {item.patch && <span>Patch: {item.patch.nome}</span>}

                    {personalizacao && (
                      <span>Personalização: {personalizacao}</span>
                    )}

                    <span>{saleModeLabel(item.modoVenda, item.prazoDias)}</span>

                    <span className="cart-item-unit">
                      {formatMoney(item.valorUnitario)} cada
                    </span>

                    <small>{formatMoney(item.valorTotal)}</small>

                    {notice && <span>{notice}</span>}

                    {warning && (
                      <p className="cart-item-warning" role="alert">
                        {warning}
                      </p>
                    )}

                    <div className="cart-quantity">
                      <button
                        type="button"
                        aria-label={`Diminuir quantidade de ${nome}`}
                        disabled={pending || item.quantidade <= 1}
                        onClick={() =>
                          updateItem(item.id, {
                            quantidade: item.quantidade - 1,
                          })
                        }
                      >
                        <Minus size={14} aria-hidden="true" />
                      </button>

                      <span aria-label={`Quantidade: ${item.quantidade}`}>
                        {item.quantidade}
                      </span>

                      <button
                        type="button"
                        aria-label={`Aumentar quantidade de ${nome}`}
                        disabled={
                          pending ||
                          item.indisponivel ||
                          item.quantidade >= MAX_QUANTIDADE ||
                          item.quantidade >= limite
                        }
                        onClick={() =>
                          updateItem(item.id, {
                            quantidade: item.quantidade + 1,
                          })
                        }
                      >
                        <Plus size={14} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        className="cart-remove"
                        aria-label={`Remover ${nome} do carrinho`}
                        disabled={pending}
                        onClick={() => removeItem(item.id)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {isAuthenticated && items.length > 0 && (
          <footer className="cart-drawer-footer">
            <div className="cart-subtotal">
              <span>Subtotal</span>

              <strong>{formatMoney(subtotal)}</strong>
            </div>

            <Link
              to="/carrinho"
              className="cart-button secondary"
              onClick={closeDrawer}
            >
              Ver Carrinho
            </Link>

            {/* A finalização passa por /carrinho, onde o frete é calculado.
                Itens com aviso bloqueiam (revisar em /carrinho) */}
            {items.some((item) => getCartItemWarning(item, items)) ? (
              <button
                type="button"
                className="cart-button primary"
                disabled
                title="Revise os itens com aviso para continuar"
              >
                Finalizar Compra
              </button>
            ) : (
              <Link
                to="/carrinho"
                className="cart-button primary"
                onClick={closeDrawer}
              >
                Finalizar Compra
              </Link>
            )}
          </footer>
        )}
      </aside>
    </>
  );
}
