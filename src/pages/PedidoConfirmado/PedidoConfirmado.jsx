import { useEffect, useRef } from "react";
import { CircleCheck, Clock, RotateCcw, XCircle } from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import { Button, EmptyState, Skeleton } from "../../components/Ui";

import useOrder from "../../hooks/useOrder";
import useOrderPayment from "../../hooks/useOrderPayment";
import { maskCep } from "../../mappers/address.mapper";
import { formatMoney } from "../../utils/cartItem";
import {
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "../../utils/order";

import PagamentoPedido, { podePagarOnline } from "./components/PagamentoPedido";

import "./PedidoConfirmado.css";

// Cabeçalho por situação: sucesso só para pedido válido. Cancelado/expirado
// têm título e ícone próprios; o detalhe fica no quadro de pagamento.
// Estornado (REFUNDED) não é cancelamento nem expiração.
function getCabecalho(order) {
  if (order.status === "REFUNDED") {
    return { Icone: RotateCcw, titulo: "Pedido estornado", tipo: "estornado" };
  }

  if (order.status !== "CANCELED") {
    return { Icone: CircleCheck, titulo: "Pedido criado!", tipo: "sucesso" };
  }

  if (order.motivoCancelamento === "EXPIRACAO") {
    return { Icone: Clock, titulo: "Este pedido expirou", tipo: "encerrado" };
  }

  return {
    Icone: XCircle,
    titulo: "Este pedido foi cancelado",
    tipo: "encerrado",
  };
}

/**
 * Confirmação do pedido recém-criado. Usa a resposta da criação (state da
 * navegação) ou carrega GET /orders/:id (ex.: ao recarregar a página).
 *
 * Pagamento (InfinitePay):
 * - vindo do checkout da loja (state.iniciarPagamento), abre o pagamento uma
 *   vez; o state é limpo antes, para que voltar/atualizar não repita nada;
 * - na volta do checkout hospedado (redirect_url com transaction_nsu e slug),
 *   pede ao backend a verificação no payment_check; os parâmetros saem da URL
 *   em seguida. O navegador nunca confirma o pagamento sozinho.
 */
export default function PedidoConfirmado() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const created = location.state?.order;
  const initialOrder = created && String(created.id) === id ? created : null;

  const { order, loading, error, reload, setOrder } = useOrder(
    id,
    initialOrder
  );
  const pagamento = useOrderPayment(id, setOrder);
  const { pagar, verificar } = pagamento;

  const [searchParams] = useSearchParams();
  const transactionNsu = searchParams.get("transaction_nsu");
  const slug = searchParams.get("slug");
  const orderNsu = searchParams.get("order_nsu");
  const iniciarPagamento = Boolean(location.state?.iniciarPagamento);

  const retornoTratado = useRef(false);
  const inicioTratado = useRef(false);

  // Volta do checkout hospedado: verificação no servidor (uma vez)
  useEffect(() => {
    if (!order || retornoTratado.current || !transactionNsu || !slug) return;

    retornoTratado.current = true;
    // Tira os identificadores da URL (atualizar não reenvia nada)
    navigate(location.pathname, { replace: true });

    if (order.pagamento?.status !== "PAID") {
      verificar({ orderNsu, transactionNsu, slug });
    }
  }, [
    order,
    transactionNsu,
    slug,
    orderNsu,
    navigate,
    location.pathname,
    verificar,
  ]);

  // Pedido acabou de ser criado: abre o pagamento uma única vez
  useEffect(() => {
    if (!order || inicioTratado.current || !iniciarPagamento) return;

    inicioTratado.current = true;
    navigate(location.pathname, { replace: true, state: { order } });

    if (podePagarOnline(order)) pagar();
  }, [order, iniciarPagamento, navigate, location.pathname, pagar]);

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
  const cabecalho = getCabecalho(order);

  return (
    <div className="container pedido-confirmado-pagina">
      <section
        className="pedido-confirmado-card"
        aria-labelledby="pedido-confirmado-titulo"
      >
        <cabecalho.Icone
          className={`pedido-confirmado-icone pedido-confirmado-icone--${cabecalho.tipo}`}
          size={48}
          aria-hidden="true"
          data-testid="pedido-confirmado-icone"
        />

        <h1 id="pedido-confirmado-titulo">{cabecalho.titulo}</h1>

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

        {order.pagamento && (
          <PagamentoPedido
            order={order}
            abrindo={pagamento.abrindo}
            verificando={pagamento.verificando}
            resultado={pagamento.resultado}
            erro={pagamento.erro}
            onPagar={pagar}
            onAtualizar={reload}
          />
        )}

        <p className="pedido-confirmado-nota">
          Guarde o código do pedido para acompanhar a entrega.
        </p>

        <Link to="/" className="pedido-confirmado-continuar">
          Continuar comprando
        </Link>
      </section>
    </div>
  );
}
