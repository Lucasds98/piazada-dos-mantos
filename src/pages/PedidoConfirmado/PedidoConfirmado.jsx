import { CircleCheck } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../../components/Ui";

import useOrder from "../../hooks/useOrder";
import { maskCep } from "../../mappers/address.mapper";
import { formatMoney } from "../../utils/cartItem";
import {
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "../../utils/order";

import "./PedidoConfirmado.css";

/**
 * Confirmação do pedido recém-criado. Usa a resposta da criação (state da
 * navegação) ou carrega GET /orders/:id (ex.: ao recarregar a página).
 */
export default function PedidoConfirmado() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const created = location.state?.order;
  const initialOrder = created && String(created.id) === id ? created : null;

  const { order, loading, error, reload } = useOrder(id, initialOrder);

  if (loading) {
    return (
      <div className="container pedido-confirmado-pagina">
        <Skeleton variant="rect" height={360} radius={14} />
      </div>
    );
  }

  if (error || !order) {
    const naoEncontrado = error?.response?.status === 404;

    return (
      <div className="container pedido-confirmado-pagina">
        <EmptyState
          title={
            naoEncontrado
              ? "Pedido não encontrado."
              : "Não foi possível carregar o pedido."
          }
          description={
            naoEncontrado
              ? "Confira o endereço da página."
              : "Verifique sua conexão e tente novamente."
          }
          action={
            naoEncontrado ? (
              <Button onClick={() => navigate("/")}>Voltar à loja</Button>
            ) : (
              <Button onClick={reload}>Tentar novamente</Button>
            )
          }
        />
      </div>
    );
  }

  const quantidadeItens = (order.itens ?? []).reduce(
    (sum, item) => sum + item.quantidade,
    0
  );
  const entrega = order.entrega ?? {};

  return (
    <div className="container pedido-confirmado-pagina">
      <section
        className="pedido-confirmado-card"
        aria-labelledby="pedido-confirmado-titulo"
      >
        <CircleCheck
          className="pedido-confirmado-icone"
          size={48}
          aria-hidden="true"
        />

        <h1 id="pedido-confirmado-titulo">Pedido criado!</h1>

        <p className="pedido-confirmado-codigo">
          Código do pedido: <strong>{order.codigo}</strong>
        </p>

        {/* Preços recalculados pelo backend na confirmação */}
        {initialOrder?.precosAtualizados && (
          <p className="pedido-confirmado-aviso" role="status">
            Alguns preços foram atualizados na confirmação. Os valores abaixo
            são os do seu pedido.
          </p>
        )}

        <dl className="pedido-confirmado-dados">
          <div>
            <dt>Status</dt>
            <dd data-testid="pedido-status">
              {getOrderStatusLabel(order.status)}
            </dd>
          </div>

          <div>
            <dt>Forma de pagamento</dt>
            <dd data-testid="pedido-pagamento">
              {order.pagamento
                ? getPaymentMethodLabel(order.pagamento.metodo)
                : "—"}
            </dd>
          </div>

          {order.pagamento && (
            <div>
              <dt>Pagamento</dt>
              <dd>{getPaymentStatusLabel(order.pagamento.status)}</dd>
            </div>
          )}

          <div>
            <dt>Itens</dt>
            <dd>
              {quantidadeItens} {quantidadeItens === 1 ? "unidade" : "unidades"}
            </dd>
          </div>

          <div>
            <dt>Entrega</dt>
            <dd>
              {entrega.cidade}/{entrega.estado}
              {entrega.cep ? ` · CEP ${maskCep(entrega.cep)}` : ""}
            </dd>
          </div>
        </dl>

        <div className="pedido-confirmado-valores">
          <div>
            <span>Produtos</span>
            <span>{formatMoney(order.subtotal)}</span>
          </div>

          <div>
            <span>Frete</span>
            <span>{formatMoney(order.frete)}</span>
          </div>

          <div className="pedido-confirmado-total">
            <span>Total</span>
            <strong data-testid="pedido-total">
              {formatMoney(order.total)}
            </strong>
          </div>
        </div>

        <p className="pedido-confirmado-nota">
          Guarde o código do pedido. O pagamento está registrado como pendente.
        </p>

        <Link to="/" className="pedido-confirmado-continuar">
          Continuar comprando
        </Link>
      </section>
    </div>
  );
}
