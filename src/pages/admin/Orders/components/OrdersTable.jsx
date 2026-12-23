import { Truck } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "../../../../components/Ui";
import { formatMoney } from "../../../../utils/cartItem";
import {
  formatOrderDate,
  getOrderStatusColor,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "../../../../utils/order";

/** Tabela de pedidos do admin (só leitura; cada linha abre o detalhe). */
export default function OrdersTable({ orders }) {
  return (
    <div className="entity-table-wrapper">
      <table className="entity-table admin-orders-table">
        <thead>
          <tr>
            <th>Pedido</th>
            <th>Cliente</th>
            <th>Data</th>
            <th>Status</th>
            <th>Etapa Piazada</th>
            <th>Pagamento</th>
            <th>Rastreio</th>
            <th style={{ textAlign: "right" }}>Total</th>
            <th aria-label="Ações" />
          </tr>
        </thead>

        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <Link
                  to={`/admin/orders/${order.id}`}
                  className="admin-orders-codigo"
                >
                  {order.codigo}
                </Link>
                {order.codigoAcompanhamento && (
                  <span className="admin-orders-sub">
                    {order.codigoAcompanhamento}
                  </span>
                )}
              </td>

              <td>
                <span
                  className="admin-orders-cliente"
                  title={order.cliente?.nome}
                >
                  {order.cliente?.nome ?? "—"}
                </span>
                {order.cliente?.email && (
                  <span
                    className="admin-orders-sub"
                    title={order.cliente.email}
                  >
                    {order.cliente.email}
                  </span>
                )}
              </td>

              <td>{formatOrderDate(order.createdAt, { withTime: true })}</td>

              <td>
                <Badge
                  color={getOrderStatusColor(order.status)}
                  variant="outlined"
                  size="sm"
                >
                  {getOrderStatusLabel(order.status)}
                </Badge>
              </td>

              <td>{order.acompanhamentoAtual?.rotulo ?? "—"}</td>

              <td>
                {order.pagamento
                  ? `${getPaymentMethodLabel(
                      order.pagamento.metodo
                    )} · ${getPaymentStatusLabel(order.pagamento.status)}`
                  : "—"}
                {order.atencaoPagamento && (
                  <Badge color="danger" variant="filled" size="sm">
                    Requer atenção
                  </Badge>
                )}
              </td>

              <td>
                {order.temRastreio ? (
                  <span className="admin-orders-rastreio">
                    <Truck size={15} aria-hidden="true" />
                    Informado
                  </span>
                ) : (
                  <span className="admin-orders-sub">—</span>
                )}
              </td>

              <td className="admin-orders-total">{formatMoney(order.total)}</td>

              <td>
                <Link
                  to={`/admin/orders/${order.id}`}
                  className="admin-orders-abrir"
                  aria-label={`Abrir pedido ${order.codigo}`}
                >
                  Abrir
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
