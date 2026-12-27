import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";

import {
  Button,
  EmptyState,
  QuantitySelector,
  Skeleton,
} from "../../components/Ui";

import useCart from "../../hooks/useCart";
import ShippingContact from "../../components/ShippingContact/ShippingContact";
import useShippingQuote from "../../hooks/useShippingQuote";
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

import "./Carrinho.css";

const MAX_QUANTIDADE = 99;

// Por que o frete ainda não libera a finalização e o que o cliente deve fazer
// (null = há cotação válida)
function getBloqueioFrete({ cotacao, semValor, loading, error, podeCalcular }) {
  if (loading) return "Aguarde o cálculo do frete para continuar.";
  if (cotacao) return null;
  if (semValor) {
    return "Combine o frete pelo WhatsApp ou informe outro CEP para continuar.";
  }
  if (error?.tipo === "invalido") {
    return "Confira o CEP e calcule o frete para continuar.";
  }
  if (error?.tipo === "limite") {
    return "Aguarde o tempo indicado e calcule o frete para continuar.";
  }
  if (error) return "Calcule o frete novamente para continuar.";
  if (podeCalcular) return "Clique em “Calcular frete” para continuar.";

  return "Informe seu CEP e calcule o frete para continuar.";
}

export default function Carrinho() {
  const navigate = useNavigate();

  const {
    items,
    quantidadeTotal,
    subtotal,
    loading,
    error,
    busy,
    isItemPending,
    updateItem,
    removeItem,
    clearCart,
    refreshCart,
  } = useCart();

  // Cotação de frete (somente nesta página; invalida quando o carrinho muda)
  const frete = useShippingQuote(items);
  const { cotacao, semValor } = frete;

  // Esvaziar pede confirmação na própria página (sem diálogo do navegador)
  const [confirmarLimpar, setConfirmarLimpar] = useState(false);

  async function handleClear() {
    await clearCart();
    setConfirmarLimpar(false);
  }

  if (loading && !items.length) {
    return (
      <div className="container carrinho-pagina">
        <h1 className="page-title">Meu carrinho</h1>

        <div className="carrinho-layout">
          <div className="carrinho-itens">
            {[1, 2].map((item) => (
              <Skeleton key={item} variant="rect" height={132} radius={14} />
            ))}
          </div>

          <Skeleton variant="rect" height={260} radius={14} />
        </div>
      </div>
    );
  }

  if (error && !items.length) {
    return (
      <div className="container carrinho-pagina">
        <h1 className="page-title">Meu carrinho</h1>

        <EmptyState
          title="Não foi possível carregar seu carrinho."
          description="Verifique sua conexão e tente novamente."
          action={<Button onClick={refreshCart}>Tentar novamente</Button>}
        />
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="container carrinho-pagina">
        <h1 className="page-title">Meu carrinho</h1>

        <EmptyState
          title="Seu carrinho está vazio."
          description="Escolha suas camisas favoritas e elas aparecerão aqui."
          action={
            <Button onClick={() => navigate("/")}>Explorar camisas</Button>
          }
        />
      </div>
    );
  }

  const precisaAtencao = items.some((item) => getCartItemWarning(item, items));
  const bloqueio = precisaAtencao
    ? "Revise os itens com aviso para continuar."
    : getBloqueioFrete(frete);

  return (
    <div className="container carrinho-pagina">
      <h1 className="page-title">Meu carrinho</h1>

      {precisaAtencao && (
        <p className="carrinho-alerta" role="alert">
          Alguns itens mudaram depois de serem adicionados. Revise-os antes de
          finalizar a compra.
        </p>
      )}

      <div className="carrinho-layout">
        <section className="carrinho-itens" aria-label="Itens do carrinho">
          <ul>
            {items.map((item) => {
              const image = getCartItemImage(item);
              const pending = isItemPending(item.id);
              const warning = getCartItemWarning(item, items);
              const notice = getCartItemNotice(item, items);
              const personalizacao = getPersonalizationLabel(item);
              const nome = item.product?.nome ?? "Produto indisponível";
              const max = item.indisponivel
                ? item.quantidade
                : getCartItemLimit(item, MAX_QUANTIDADE, items);

              return (
                <li
                  key={item.id}
                  className={`carrinho-item ${
                    item.indisponivel ? "is-indisponivel" : ""
                  } ${pending ? "is-pending" : ""}`}
                >
                  <div className="carrinho-item-imagem">
                    {image.src ? (
                      <img
                        src={image.src}
                        alt={nome}
                        loading="lazy"
                        onError={(event) =>
                          handleCartImageError(event, image.fallback)
                        }
                      />
                    ) : null}
                  </div>

                  <div className="carrinho-item-info">
                    {item.productId ? (
                      <Link
                        to={`/produto/${item.productId}`}
                        className="carrinho-item-nome"
                      >
                        {nome}
                      </Link>
                    ) : (
                      <span className="carrinho-item-nome">{nome}</span>
                    )}

                    <p className="carrinho-item-detalhe">
                      {getVariantLabel(item.variant)} · Tamanho{" "}
                      {item.tamanho?.nome}
                    </p>

                    {item.patch && (
                      <p className="carrinho-item-detalhe">
                        Patch: {item.patch.nome}
                      </p>
                    )}

                    {personalizacao && (
                      <p className="carrinho-item-detalhe">
                        Personalização: {personalizacao}
                      </p>
                    )}

                    <p
                      className={`carrinho-item-detalhe carrinho-item-modo ${
                        item.modoVenda === "SOB_ENCOMENDA" ? "encomenda" : ""
                      }`}
                    >
                      {saleModeLabel(item.modoVenda, item.prazoDias)}
                    </p>

                    <p className="carrinho-item-unitario">
                      {formatMoney(item.valorUnitario)} cada
                    </p>

                    {item.indisponivel && (
                      <span className="carrinho-item-badge">Indisponível</span>
                    )}

                    {notice && (
                      <p className="carrinho-item-detalhe carrinho-item-modo encomenda">
                        {notice}
                      </p>
                    )}

                    {warning && (
                      <p className="carrinho-item-aviso" role="alert">
                        {warning}
                      </p>
                    )}
                  </div>

                  <div className="carrinho-item-acoes">
                    <QuantitySelector
                      className="carrinho-quantidade"
                      value={item.quantidade}
                      min={1}
                      max={Math.max(1, max)}
                      disabled={pending}
                      label={`quantidade de ${nome}`}
                      onChange={(quantidade) =>
                        updateItem(item.id, { quantidade })
                      }
                    />

                    <strong className="carrinho-item-total">
                      {formatMoney(item.valorTotal)}
                    </strong>

                    <button
                      type="button"
                      className="carrinho-remover"
                      disabled={pending}
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remover ${nome} do carrinho`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      <span>Remover</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="carrinho-resumo" aria-labelledby="carrinho-resumo">
          <h2 id="carrinho-resumo">Resumo</h2>

          <div className="carrinho-resumo-linha">
            <span>Itens</span>
            <span>{quantidadeTotal}</span>
          </div>

          {cotacao ? (
            <>
              {/* Valores da cotação: subtotal, frete e total do backend */}
              <div className="carrinho-resumo-linha">
                <span>Subtotal</span>
                <span>{formatMoney(cotacao.subtotal)}</span>
              </div>

              <div className="carrinho-resumo-linha" data-testid="resumo-frete">
                <span>Frete</span>
                <span
                  className={cotacao.freteGratis ? "carrinho-frete-gratis" : ""}
                >
                  {cotacao.freteGratis ? "Grátis" : formatMoney(cotacao.frete)}
                </span>
              </div>

              <div className="carrinho-resumo-linha carrinho-resumo-total">
                <span>Total</span>
                <strong data-testid="resumo-total">
                  {formatMoney(cotacao.total)}
                </strong>
              </div>
            </>
          ) : (
            <>
              <div className="carrinho-resumo-linha carrinho-resumo-total">
                <span>Subtotal</span>
                <strong>
                  {formatMoney(semValor ? semValor.subtotal : subtotal)}
                </strong>
              </div>

              {semValor && (
                <div
                  className="carrinho-resumo-linha"
                  data-testid="resumo-frete"
                >
                  <span>Frete</span>
                  <span>A combinar</span>
                </div>
              )}
            </>
          )}

          <form
            className="carrinho-frete"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              frete.calcular();
            }}
          >
            <label htmlFor="carrinho-cep">CEP de entrega</label>

            <div className="carrinho-frete-campo">
              <input
                id="carrinho-cep"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="00000-000"
                maxLength={9}
                value={frete.cep}
                onChange={(event) => frete.setCep(event.target.value)}
                aria-describedby="carrinho-frete-mensagem"
                aria-invalid={frete.error?.tipo === "invalido" || undefined}
              />

              <button
                type="submit"
                className="carrinho-frete-calcular"
                disabled={!frete.podeCalcular}
                aria-busy={frete.loading}
              >
                {frete.loading ? "Calculando..." : "Calcular frete"}
              </button>
            </div>

            <div id="carrinho-frete-mensagem" aria-live="polite">
              {frete.error ? (
                <p
                  className={`carrinho-frete-erro carrinho-frete-erro--${frete.error.tipo}`}
                  role="alert"
                >
                  {frete.error.mensagem}
                </p>
              ) : semValor ? (
                <ShippingContact cotacao={semValor} />
              ) : cotacao?.freteGratis ? (
                <p className="carrinho-frete-info carrinho-frete-info--gratis">
                  Você ganhou frete grátis!
                </p>
              ) : cotacao && cotacao.faltaParaFreteGratis > 0 ? (
                <p className="carrinho-frete-info">
                  Faltam {formatMoney(cotacao.faltaParaFreteGratis)} para você
                  ganhar frete grátis.
                </p>
              ) : null}
            </div>
          </form>

          {/* Itens indisponíveis, acima do estoque ou falta de uma cotação
              válida de frete bloqueiam o checkout */}
          <button
            type="button"
            className="carrinho-finalizar"
            disabled={Boolean(bloqueio) || busy}
            onClick={() => navigate("/checkout")}
            aria-describedby={
              bloqueio ? "carrinho-finalizar-bloqueio" : undefined
            }
          >
            Finalizar compra
          </button>

          {bloqueio && (
            <p
              id="carrinho-finalizar-bloqueio"
              className="carrinho-resumo-nota"
            >
              {bloqueio}
            </p>
          )}

          <Link to="/" className="carrinho-continuar">
            Continuar comprando
          </Link>

          {confirmarLimpar ? (
            <div className="carrinho-limpar-confirmar" role="group">
              <p>Remover todos os itens do carrinho?</p>

              <div>
                <button
                  type="button"
                  className="carrinho-limpar-sim"
                  disabled={busy}
                  onClick={handleClear}
                >
                  Sim, esvaziar
                </button>

                <button
                  type="button"
                  className="carrinho-limpar-nao"
                  onClick={() => setConfirmarLimpar(false)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="carrinho-limpar"
              disabled={busy}
              onClick={() => setConfirmarLimpar(true)}
            >
              Esvaziar carrinho
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
