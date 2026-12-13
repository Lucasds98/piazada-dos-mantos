import { ChevronRight, Package } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge, EmptyState, Skeleton } from "../../../components/Ui";
import useOrders from "../../../hooks/useOrders";
import { formatMoney } from "../../../utils/cartItem";
import {
  formatOrderDate,
  getOrderStatusColor,
  getOrderStatusLabel,
} from "../../../utils/order";

import ContaErro from "./ContaErro";

// Atalho: os mais recentes; a lista completa fica em /pedidos
const RECENTES = 5;

/** Pedidos recentes com atalho para o detalhe e o acompanhamento. */
export default function MeusPedidos() {
  const { orders, total, loading, error, reload } = useOrders();

  if (loading) {
    return (
      <div className="minha-conta-carregando" aria-busy="true">
        <Skeleton height={72} />
        <Skeleton height={72} />
      </div>
    );
  }

  if (error) {
    return (
      <ContaErro
        error={error}
        mensagem="Não foi possível carregar seus pedidos."
        onRetry={reload}
      />
    );
  }

  if (!orders.length) {
    return (
      <EmptyState
        icon={<Package size={40} />}
        title="Você ainda não fez pedidos"
        description="Quando você comprar, seus pedidos e o acompanhamento da entrega aparecem aqui."
        action={
          <Link to="/" className="minha-conta-link">
            Ir para a loja
          </Link>
        }
      />
    );
  }

  return (
    <div className="minha-conta-pedidos">
      <ul className="minha-conta-pedidos-lista">
        {orders.slice(0, RECENTES).map((pedido) => (
          <li key={pedido.id}>
            <Link
              to={`/pedidos/${pedido.id}`}
              className="minha-conta-pedido"
              aria-label={`Pedido ${pedido.codigo}, ${getOrderStatusLabel(
                pedido.status
              )}, ${formatMoney(pedido.total)}. Ver detalhes e acompanhamento`}
            >
              <span className="minha-conta-pedido-id">
                <strong>{pedido.codigo}</strong>
                <small>{formatOrderDate(pedido.createdAt)}</small>
              </span>

              <span className="minha-conta-pedido-etapa">
                <Badge
                  color={getOrderStatusColor(pedido.status)}
                  variant="outlined"
                  size="sm"
                >
                  {getOrderStatusLabel(pedido.status)}
                </Badge>
                {pedido.acompanhamentoAtual?.rotulo && (
                  <small>{pedido.acompanhamentoAtual.rotulo}</small>
                )}
              </span>

              <span className="minha-conta-pedido-total">
                {formatMoney(pedido.total)}
                <ChevronRight size={18} aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="minha-conta-acoes">
        <Link to="/pedidos" className="minha-conta-link">
          Ver todos os pedidos ({total})
        </Link>
      </div>
    </div>
  );
}
