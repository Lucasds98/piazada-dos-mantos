import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Badge, Button, EmptyState, Skeleton } from "../../components/Ui";

import useOrder from "../../hooks/useOrder";
import { maskCep } from "../../mappers/address.mapper";
import { formatMoney, getPersonalizationLabel } from "../../utils/cartItem";
import { resolveImageUrl } from "../../utils/imageUrl";
import { saleModeLabel } from "../../utils/saleMode";
import {
  formatOrderDate,
  formatOrderDateTime,
  getCancellationLabel,
  getOrderBadgeLabel,
  getOrderLoadError,
  getOrderStatusColor,
  getOrderSituation,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "../../utils/order";

import { podePagarOnline } from "../PedidoConfirmado/components/PagamentoPedido";

import CancelarPedido from "./components/CancelarPedido";
import OrderTracking from "./components/OrderTracking";

import "./PedidoDetalhe.css";

// Só ids inteiros positivos chegam à API (o backend decide se é do usuário)
const ID_VALIDO = /^[1-9]\d*$/;

/** Detalhe de um pedido do usuário (GET /orders/:id), como gravado na compra. */
export default function PedidoDetalhe() {
  const { id } = useParams();

  return (
    <div className="container pedido-detalhe-pagina">
      <Link to="/pedidos" className="pedido-detalhe-voltar">
        <ArrowLeft size={16} aria-hidden="true" />
        Meus pedidos
      </Link>

      {ID_VALIDO.test(id ?? "") ? (
        <PedidoDetalheConteudo key={id} id={id} />
      ) : (
        <PedidoNaoEncontrado />
      )}
    </div>
  );
}

function PedidoNaoEncontrado() {
  const navigate = useNavigate();

  return (
    <EmptyState
      title="Pedido não encontrado."
      description="Ele não existe ou não pertence à sua conta."
      action={
        <Button onClick={() => navigate("/pedidos")}>Ver meus pedidos</Button>
      }
    />
  );
}

function PedidoDetalheConteudo({ id }) {
  const { order, loading, error, reload, setOrder } = useOrder(id);

  if (loading) {
    return (
      <div className="pedido-detalhe-layout" aria-busy="true">
        <Skeleton variant="rect" height={360} radius={14} />
        <Skeleton variant="rect" height={260} radius={14} />
      </div>
    );
  }

  if (error || !order) {
    const falha = getOrderLoadError(error);

    if (falha.notFound) return <PedidoNaoEncontrado />;

    return (
      <EmptyState
        title={falha.title}
        description={falha.description}
        action={
          falha.canRetry ? (
            <Button onClick={reload}>Tentar novamente</Button>
          ) : null
        }
      />
    );
  }

  const entrega = order.entrega ?? {};
  const historico = order.historico ?? [];
  const aguardandoPagamento = ["PENDING", "WAITING_PAYMENT"].includes(
    order.status
  );
  const cancelamento =
    order.status === "CANCELED"
      ? getCancellationLabel(order.motivoCancelamento)
      : null;

  return (
    <>
      <header className="pedido-detalhe-cabecalho">
        <div>
          <h1 className="page-title">Pedido {order.codigo}</h1>
          <p className="pedido-detalhe-data">
            Realizado em {formatOrderDate(order.createdAt, { withTime: true })}
          </p>
        </div>

        <Badge color={getOrderStatusColor(order.status)} variant="outlined">
          {getOrderBadgeLabel(order)}
        </Badge>
      </header>

      {/* 1–4: código, etapa atual, timeline e rastreio da transportadora */}
      <OrderTracking
        situacao={getOrderSituation(order)}
        acompanhamento={order.acompanhamento}
        transportadora={order.transportadora}
        codigoRastreio={order.codigoRastreio}
        previsaoEntrega={order.previsaoEntrega}
      />

      {/* 5–9: produtos, endereço, pagamento, valores e histórico */}
      <div className="pedido-detalhe-layout">
        <section
          className="pedido-detalhe-secao pedido-detalhe-produtos"
          aria-labelledby="pedido-produtos-titulo"
        >
          <h2 id="pedido-produtos-titulo">Produtos</h2>

          <ul className="pedido-detalhe-itens">
            {(order.itens ?? []).map((item) => {
              const personalizacao = getPersonalizationLabel(item);

              return (
                <li key={item.id} className="pedido-detalhe-item">
                  <div className="pedido-detalhe-item-imagem">
                    {resolveImageUrl(item.imagem, null) ? (
                      <img
                        src={resolveImageUrl(item.imagem, null)}
                        alt=""
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.style.visibility = "hidden";
                        }}
                      />
                    ) : null}
                  </div>

                  <div className="pedido-detalhe-item-info">
                    <span className="pedido-detalhe-item-nome">
                      {item.nomeProduto}
                    </span>

                    <span className="pedido-detalhe-item-detalhe">
                      {[item.variante, `Tam. ${item.tamanho}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>

                    {item.sku && (
                      <span className="pedido-detalhe-item-detalhe">
                        SKU: {item.sku}
                      </span>
                    )}

                    <span className="pedido-detalhe-item-detalhe">
                      {item.quantidade} × {formatMoney(item.precoUnitario)}
                    </span>

                    {item.nomePatch && (
                      <span className="pedido-detalhe-item-detalhe">
                        Patch: {item.nomePatch}
                        {item.precoPatch
                          ? ` (+ ${formatMoney(item.precoPatch)})`
                          : ""}
                      </span>
                    )}

                    {personalizacao && (
                      <span className="pedido-detalhe-item-detalhe">
                        Personalização: {personalizacao}
                      </span>
                    )}

                    <span className="pedido-detalhe-item-detalhe">
                      {saleModeLabel(item.modoVenda, item.prazoDias)}
                    </span>
                  </div>

                  <strong className="pedido-detalhe-item-subtotal">
                    {formatMoney(item.subtotal)}
                  </strong>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="pedido-detalhe-lateral">
          <section
            className="pedido-detalhe-secao"
            aria-labelledby="pedido-endereco-titulo"
          >
            <h2 id="pedido-endereco-titulo">Endereço de entrega</h2>

            {/* Snapshot gravado no pedido (não o endereço atual) */}
            <address className="pedido-detalhe-endereco">
              {entrega.destinatario && <strong>{entrega.destinatario}</strong>}
              <span>
                {entrega.endereco}, {entrega.numero}
                {entrega.complemento ? ` — ${entrega.complemento}` : ""}
              </span>
              <span>
                {entrega.bairro} — {entrega.cidade}/{entrega.estado}
              </span>
              {entrega.cep && <span>CEP {maskCep(entrega.cep)}</span>}
            </address>
          </section>

          <section
            className="pedido-detalhe-secao"
            aria-labelledby="pedido-pagamento-titulo"
          >
            <h2 id="pedido-pagamento-titulo">Pagamento</h2>

            {order.pagamento ? (
              <dl className="pedido-detalhe-dados">
                <div>
                  <dt>Forma</dt>
                  <dd>{getPaymentMethodLabel(order.pagamento.metodo)}</dd>
                </div>

                <div>
                  <dt>Status</dt>
                  <dd>{getPaymentStatusLabel(order.pagamento.status)}</dd>
                </div>

                {aguardandoPagamento && order.expiraEm && (
                  <div>
                    <dt>Pagar até</dt>
                    <dd data-testid="pedido-detalhe-prazo">
                      {formatOrderDateTime(order.expiraEm)}
                    </dd>
                  </div>
                )}

                {cancelamento && (
                  <div>
                    <dt>Cancelamento</dt>
                    <dd data-testid="pedido-detalhe-cancelamento">
                      {cancelamento}
                      {order.canceladoEm
                        ? ` em ${formatOrderDateTime(order.canceladoEm)}`
                        : ""}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="pedido-detalhe-vazio">
                Nenhum pagamento registrado.
              </p>
            )}

            {/* Pagamento online ainda possível: segue para a página do
                pedido, que abre o checkout da InfinitePay */}
            {podePagarOnline(order) && (
              <Link
                to={`/pedido-confirmado/${order.id}`}
                state={{ iniciarPagamento: true }}
                className="pedido-detalhe-pagar"
              >
                Pagar agora
              </Link>
            )}

            {/* Só antes do pagamento (o backend decide: podeCancelar) */}
            <CancelarPedido
              order={order}
              setOrder={setOrder}
              onAtualizar={reload}
            />
          </section>

          <section
            className="pedido-detalhe-secao"
            aria-labelledby="pedido-valores-titulo"
          >
            <h2 id="pedido-valores-titulo">Valores</h2>

            <dl className="pedido-detalhe-valores">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatMoney(order.subtotal)}</dd>
              </div>

              <div>
                <dt>Frete</dt>
                <dd>{formatMoney(order.frete)}</dd>
              </div>

              {order.desconto > 0 && (
                <div>
                  <dt>Desconto</dt>
                  <dd>− {formatMoney(order.desconto)}</dd>
                </div>
              )}

              <div className="pedido-detalhe-total">
                <dt>Total</dt>
                <dd data-testid="pedido-detalhe-total">
                  {formatMoney(order.total)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>

        {historico.length > 0 && (
          <section
            className="pedido-detalhe-secao pedido-detalhe-historico-secao"
            aria-labelledby="pedido-historico-titulo"
          >
            <h2 id="pedido-historico-titulo">Histórico</h2>

            <ol className="pedido-detalhe-historico">
              {historico.map((entrada) => (
                <li key={entrada.id}>
                  <div className="pedido-detalhe-historico-topo">
                    <strong>{getOrderStatusLabel(entrada.status)}</strong>
                    <time dateTime={entrada.createdAt}>
                      {formatOrderDate(entrada.createdAt, { withTime: true })}
                    </time>
                  </div>

                  {entrada.descricao && <p>{entrada.descricao}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}
