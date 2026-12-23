import { ChevronRight, Truck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { Badge, Button, EmptyState, Skeleton } from "../../components/Ui";

import useOrders from "../../hooks/useOrders";
import { formatMoney } from "../../utils/cartItem";
import { resolveImageUrl } from "../../utils/imageUrl";
import {
  formatOrderDate,
  getOrderBadgeLabel,
  getOrderLoadError,
  getOrderSituation,
  getOrderStatusColor,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "../../utils/order";

import "./Pedidos.css";

// Miniaturas por pedido na lista (o restante vira "+N")
const MAX_THUMBS = 3;

/** Meus pedidos: lista do usuário autenticado (GET /orders). */
export default function Pedidos() {
  const navigate = useNavigate();
  const { orders, loading, error, reload } = useOrders();

  let content;

  if (loading) {
    content = (
      <div className="pedidos-lista" aria-busy="true">
        {[1, 2, 3].map((item) => (
          <Skeleton key={item} variant="rect" height={132} radius={14} />
        ))}
      </div>
    );
  } else if (error) {
    const falha = getOrderLoadError(error, { lista: true });

    content = (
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
  } else if (!orders.length) {
    content = (
      <EmptyState
        title="Você ainda não fez nenhum pedido."
        description="Quando você finalizar uma compra, ela aparece aqui."
        action={<Button onClick={() => navigate("/")}>Ver produtos</Button>}
      />
    );
  } else {
    content = (
      <ul className="pedidos-lista">
        {orders.map((pedido) => {
          const itens = pedido.itens ?? [];
          const extras = itens.length - MAX_THUMBS;
          const selo = getOrderBadgeLabel(pedido);
          // Antes do pagamento ou cancelado: estado real em vez da etapa
          const situacao = getOrderSituation(pedido);
          const etapa = situacao
            ? situacao.rotulo
            : pedido.acompanhamentoAtual?.rotulo;

          return (
            <li key={pedido.id}>
              <Link
                to={`/pedidos/${pedido.id}`}
                className="pedidos-card"
                aria-label={`Pedido ${pedido.codigo}, ${selo}, ${formatMoney(
                  pedido.total
                )}`}
              >
                <div className="pedidos-card-topo">
                  <div className="pedidos-card-id">
                    <strong className="pedidos-card-codigo">
                      {pedido.codigo}
                    </strong>
                    <span className="pedidos-card-data">
                      {formatOrderDate(pedido.createdAt)}
                    </span>
                  </div>

                  <Badge
                    color={getOrderStatusColor(pedido.status)}
                    variant="outlined"
                    size="sm"
                  >
                    {selo}
                  </Badge>
                </div>

                {/* Acompanhamento Piazada (código + etapa atual do backend) */}
                {pedido.codigoAcompanhamento && (
                  <div className="pedidos-card-acompanhamento">
                    <span className="pedidos-card-acompanhamento-codigo">
                      {pedido.codigoAcompanhamento}
                    </span>

                    {etapa && (
                      <span
                        className={`pedidos-card-etapa${
                          situacao
                            ? ` pedidos-card-etapa--${situacao.tipo}`
                            : ""
                        }`}
                        data-testid="pedidos-card-etapa"
                      >
                        <span
                          className="pedidos-card-etapa-ponto"
                          aria-hidden="true"
                        />
                        {etapa}
                      </span>
                    )}
                  </div>
                )}

                <div className="pedidos-card-corpo">
                  {itens.length > 0 && (
                    <div className="pedidos-card-thumbs" aria-hidden="true">
                      {itens.slice(0, MAX_THUMBS).map((item) => (
                        <span key={item.id} className="pedidos-card-thumb">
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
                        </span>
                      ))}

                      {extras > 0 && (
                        <span className="pedidos-card-thumb pedidos-card-mais">
                          +{extras}
                        </span>
                      )}
                    </div>
                  )}

                  <dl className="pedidos-card-dados">
                    <div>
                      <dt>Itens</dt>
                      <dd>
                        {pedido.quantidadeItens}{" "}
                        {pedido.quantidadeItens === 1 ? "unidade" : "unidades"}
                      </dd>
                    </div>

                    {pedido.pagamento && (
                      <div>
                        <dt>Pagamento</dt>
                        <dd>
                          {getPaymentMethodLabel(pedido.pagamento.metodo)} ·{" "}
                          {getPaymentStatusLabel(pedido.pagamento.status)}
                        </dd>
                      </div>
                    )}

                    {pedido.entrega?.cidade && (
                      <div>
                        <dt>Entrega</dt>
                        <dd>
                          {pedido.entrega.cidade}/{pedido.entrega.estado}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="pedidos-card-rodape">
                  {/* Só aparece se o backend devolver o rastreio no resumo */}
                  {pedido.codigoRastreio ? (
                    <span className="pedidos-card-rastreio">
                      <Truck size={16} aria-hidden="true" />
                      Rastreio disponível
                    </span>
                  ) : (
                    <span />
                  )}

                  <span className="pedidos-card-total">
                    {formatMoney(pedido.total)}
                    <ChevronRight size={18} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="container pedidos-pagina">
      <h1 className="page-title">Meus pedidos</h1>

      {content}
    </div>
  );
}
