import { useCallback, useState } from "react";
import { ArrowLeft, CircleAlert, Pencil } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
} from "../../../components/Ui";

import useAdminOrderActions from "../../../hooks/useAdminOrderActions";
import useOrder from "../../../hooks/useOrder";
import { maskCep } from "../../../mappers/address.mapper";
import { formatMoney, getPersonalizationLabel } from "../../../utils/cartItem";
import { resolveImageUrl } from "../../../utils/imageUrl";
import { SOB_ENCOMENDA, saleModeLabel } from "../../../utils/saleMode";
import {
  formatOrderDate,
  formatOrderDateTime,
  getCancellationLabel,
  getOrderLoadError,
  getOrderStatusColor,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from "../../../utils/order";

import CarrierModal from "./components/CarrierModal";
import NotificationPanel from "./components/NotificationPanel";
import StatusPanel from "./components/StatusPanel";
import TrackingPanel from "./components/TrackingPanel";

import "./Orders.css";

const ID_VALIDO = /^[1-9]\d*$/;

const SUCESSO = {
  status: "Status atualizado.",
  etapa: "Etapa registrada. O cliente será avisado por e-mail.",
  correcao: "Observação corrigida.",
  rastreio: "Rastreio da transportadora atualizado.",
};

/** Admin: detalhe do pedido com status, acompanhamento e rastreio. */
export default function OrderDetail() {
  const { id } = useParams();

  return (
    <div className="admin-order">
      <Link to="/admin/orders" className="admin-order-voltar">
        <ArrowLeft size={16} aria-hidden="true" />
        Pedidos
      </Link>

      {ID_VALIDO.test(id ?? "") ? (
        <OrderDetailContent key={id} id={id} />
      ) : (
        <NaoEncontrado />
      )}
    </div>
  );
}

function NaoEncontrado() {
  const navigate = useNavigate();

  return (
    <EmptyState
      title="Pedido não encontrado."
      action={
        <Button onClick={() => navigate("/admin/orders")}>Ver pedidos</Button>
      }
    />
  );
}

function OrderDetailContent({ id }) {
  const { order, loading, error, reload, setOrder } = useOrder(id);
  const [editandoRastreio, setEditandoRastreio] = useState(false);

  // Só a resposta do backend atualiza a tela (sem atualização otimista)
  const aplicar = useCallback((atualizado) => setOrder(atualizado), [setOrder]);
  const acoes = useAdminOrderActions(id, aplicar);

  async function executar(action, payload) {
    const ok = await acoes.run(action, payload);

    if (ok) toast.success(SUCESSO[action], { id: `admin-order-${action}` });

    return ok;
  }

  if (loading && !order) {
    return (
      <div className="admin-order-layout" aria-busy="true">
        <Skeleton variant="rect" height={420} radius={14} />
        <Skeleton variant="rect" height={320} radius={14} />
      </div>
    );
  }

  if (error || !order) {
    const falha = getOrderLoadError(error);

    if (falha.notFound) return <NaoEncontrado />;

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
  const temRastreio =
    order.transportadora || order.codigoRastreio || order.previsaoEntrega;

  return (
    <>
      <header className="admin-order-cabecalho">
        <div>
          <h1>Pedido {order.codigo}</h1>
          <p>
            {order.acompanhamento?.codigo && (
              <span className="admin-order-piazada">
                {order.acompanhamento.codigo}
              </span>
            )}
            Realizado em {formatOrderDate(order.createdAt, { withTime: true })}
          </p>
          {["PENDING", "WAITING_PAYMENT"].includes(order.status) &&
            order.expiraEm && (
              <p data-testid="admin-order-prazo">
                Prazo de pagamento: {formatOrderDateTime(order.expiraEm)}{" "}
                (expira automaticamente)
              </p>
            )}
          {order.status === "CANCELED" && order.motivoCancelamento && (
            <p data-testid="admin-order-cancelamento">
              {getCancellationLabel(order.motivoCancelamento, { admin: true })}
              {order.canceladoEm
                ? ` em ${formatOrderDateTime(order.canceladoEm)}`
                : ""}
            </p>
          )}
        </div>

        <Badge color={getOrderStatusColor(order.status)} variant="outlined">
          {getOrderStatusLabel(order.status)}
        </Badge>
      </header>

      {/* Pagamento que exige ação manual (ex.: pago em pedido cancelado,
          valor divergente, pagamento em dobro): detalhes no histórico */}
      {order.atencaoPagamento && (
        <div
          className="admin-order-atencao"
          role="alert"
          data-testid="admin-order-atencao-pagamento"
        >
          <CircleAlert size={18} aria-hidden="true" />
          <div>
            <p>
              <strong>Pagamento requer tratamento manual.</strong> Veja o
              histórico do pedido e confira a transação no aplicativo ou na
              Conta Web da InfinitePay (estornos são feitos por lá).
            </p>
            {order.motivosAtencaoPagamento?.length > 0 && (
              <ul className="admin-order-atencao-motivos">
                {order.motivosAtencaoPagamento.map((motivo) => (
                  <li key={motivo.codigo}>{motivo.descricao}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className="admin-order-layout">
        <div className="admin-order-principal">
          <TrackingPanel
            order={order}
            pending={acoes.pending}
            error={acoes.error}
            onRegister={(payload) => executar("etapa", payload)}
            onCorrect={(payload) => executar("correcao", payload)}
          />

          <Card className="admin-order-card">
            <Card.Content>
              <h2 className="admin-order-card-titulo">Produtos</h2>

              <ul className="admin-order-itens">
                {(order.itens ?? []).map((item) => {
                  const personalizacao = getPersonalizationLabel(item);

                  return (
                    <li key={item.id} className="admin-order-item">
                      <div className="admin-order-item-imagem">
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

                      <div className="admin-order-item-info">
                        <strong>{item.nomeProduto}</strong>
                        <span>
                          {[item.variante, `Tam. ${item.tamanho}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <span>SKU: {item.sku || "—"}</span>
                        <span>
                          {item.quantidade} × {formatMoney(item.precoUnitario)}
                        </span>
                        {item.nomePatch && (
                          <span>
                            Patch: {item.nomePatch}
                            {item.precoPatch
                              ? ` (+ ${formatMoney(item.precoPatch)})`
                              : ""}
                          </span>
                        )}
                        {personalizacao && (
                          <span>Personalização: {personalizacao}</span>
                        )}
                        <span>
                          {saleModeLabel(item.modoVenda, item.prazoDias)}
                        </span>
                      </div>

                      <strong className="admin-order-item-subtotal">
                        {formatMoney(item.subtotal)}
                      </strong>
                    </li>
                  );
                })}
              </ul>
            </Card.Content>
          </Card>

          {/* O aviso só existe para pedido pago com item sob encomenda */}
          {order.pagamento?.status === "PAID" &&
            (order.itens ?? []).some(
              (item) => item.modoVenda === SOB_ENCOMENDA
            ) && <NotificationPanel orderId={order.id} />}

          {(order.historico ?? []).length > 0 && (
            <Card className="admin-order-card">
              <Card.Content>
                <h2 className="admin-order-card-titulo">
                  Histórico do status interno
                </h2>

                <ol className="admin-order-historico">
                  {order.historico.map((entrada) => (
                    <li key={entrada.id}>
                      <div>
                        <strong>{getOrderStatusLabel(entrada.status)}</strong>
                        <time dateTime={entrada.createdAt}>
                          {formatOrderDate(entrada.createdAt, {
                            withTime: true,
                          })}
                        </time>
                      </div>
                      {entrada.descricao && <p>{entrada.descricao}</p>}
                      {entrada.usuario && (
                        <p className="admin-order-historico-usuario">
                          Por: {entrada.usuario}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </Card.Content>
            </Card>
          )}
        </div>

        <aside className="admin-order-lateral">
          <StatusPanel
            order={order}
            pending={acoes.pending}
            error={acoes.error}
            onChange={(payload) => executar("status", payload)}
          />

          <Card className="admin-order-card">
            <Card.Content>
              <div className="admin-order-card-topo">
                <h2 className="admin-order-card-titulo">
                  Rastreio da transportadora
                </h2>
                <Button
                  variant="text"
                  size="sm"
                  onClick={() => {
                    acoes.clearError();
                    setEditandoRastreio(true);
                  }}
                  disabled={Boolean(acoes.pending)}
                  startIcon={<Pencil size={14} aria-hidden="true" />}
                >
                  Editar
                </Button>
              </div>

              {temRastreio ? (
                <dl className="admin-order-dados">
                  <div>
                    <dt>Transportadora</dt>
                    <dd>{order.transportadora || "—"}</dd>
                  </div>
                  <div>
                    <dt>Código de rastreio</dt>
                    <dd>{order.codigoRastreio || "—"}</dd>
                  </div>
                  <div>
                    <dt>Previsão de entrega</dt>
                    <dd>
                      {order.previsaoEntrega
                        ? formatOrderDate(order.previsaoEntrega)
                        : "—"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="admin-order-nota">Nenhum rastreio informado.</p>
              )}
            </Card.Content>
          </Card>

          <Card className="admin-order-card">
            <Card.Content>
              <h2 className="admin-order-card-titulo">Valores e pagamento</h2>

              <dl className="admin-order-dados">
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatMoney(order.subtotal)}</dd>
                </div>
                <div>
                  <dt>Frete</dt>
                  <dd>{formatMoney(order.frete)}</dd>
                </div>
                <div>
                  <dt>Desconto</dt>
                  <dd>
                    {order.desconto > 0
                      ? `− ${formatMoney(order.desconto)}`
                      : formatMoney(0)}
                  </dd>
                </div>
                <div className="admin-order-total">
                  <dt>Total</dt>
                  <dd data-testid="admin-order-total">
                    {formatMoney(order.total)}
                  </dd>
                </div>
                <div>
                  <dt>Pagamento</dt>
                  <dd>
                    {order.pagamento
                      ? `${getPaymentMethodLabel(order.pagamento.metodo)} · ${getPaymentStatusLabel(order.pagamento.status)}`
                      : "—"}
                  </dd>
                </div>
                {/* Dados confirmados pela InfinitePay (payment_check) */}
                {order.pagamento?.gateway && (
                  <>
                    <div>
                      <dt>Gateway</dt>
                      <dd>InfinitePay</dd>
                    </div>
                    {order.pagamento.pagoEm && (
                      <div>
                        <dt>Confirmado em</dt>
                        <dd>
                          {formatOrderDate(order.pagamento.pagoEm, {
                            withTime: true,
                          })}
                        </dd>
                      </div>
                    )}
                    {order.pagamento.transacao && (
                      <div>
                        <dt>Transação</dt>
                        <dd className="admin-order-transacao">
                          {order.pagamento.transacao}
                        </dd>
                      </div>
                    )}
                    {order.pagamento.parcelas > 1 && (
                      <div>
                        <dt>Parcelas</dt>
                        <dd>{order.pagamento.parcelas}x</dd>
                      </div>
                    )}
                    {order.pagamento.valorPago !== null &&
                      order.pagamento.valorPago !== undefined && (
                        <div>
                          <dt>Valor pago pelo cliente</dt>
                          <dd>
                            {formatMoney(order.pagamento.valorPago)}
                            {order.pagamento.valorPago >
                              order.pagamento.valorCobrado && (
                              <span className="admin-orders-sub">
                                {" "}
                                (inclui juros do parcelamento)
                              </span>
                            )}
                          </dd>
                        </div>
                      )}
                    {order.pagamento.comprovanteUrl && (
                      <div>
                        <dt>Comprovante</dt>
                        <dd>
                          <a
                            href={order.pagamento.comprovanteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Abrir na InfinitePay
                          </a>
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
            </Card.Content>
          </Card>

          <Card className="admin-order-card">
            <Card.Content>
              <h2 className="admin-order-card-titulo">Cliente</h2>

              <dl className="admin-order-dados">
                <div>
                  <dt>Nome</dt>
                  <dd>{order.cliente?.nome ?? "—"}</dd>
                </div>
                <div>
                  <dt>E-mail</dt>
                  <dd>{order.cliente?.email ?? "—"}</dd>
                </div>
                {entrega.telefone && (
                  <div>
                    <dt>Telefone</dt>
                    <dd>{entrega.telefone}</dd>
                  </div>
                )}
                {entrega.cpf && (
                  <div>
                    <dt>CPF</dt>
                    <dd>{entrega.cpf}</dd>
                  </div>
                )}
              </dl>
            </Card.Content>
          </Card>

          <Card className="admin-order-card">
            <Card.Content>
              <h2 className="admin-order-card-titulo">Endereço de entrega</h2>

              {/* Snapshot gravado no pedido (não o endereço atual) */}
              <address className="admin-order-endereco">
                {entrega.destinatario && (
                  <strong>{entrega.destinatario}</strong>
                )}
                <span>
                  {entrega.endereco}, {entrega.numero}
                  {entrega.complemento ? ` — ${entrega.complemento}` : ""}
                </span>
                <span>
                  {entrega.bairro} — {entrega.cidade}/{entrega.estado}
                </span>
                {entrega.cep && <span>CEP {maskCep(entrega.cep)}</span>}
              </address>
            </Card.Content>
          </Card>
        </aside>
      </div>

      {editandoRastreio && (
        <CarrierModal
          order={order}
          open
          pending={acoes.pending}
          error={acoes.error}
          onClose={() => setEditandoRastreio(false)}
          onSave={async (payload) => {
            if (await executar("rastreio", payload)) setEditandoRastreio(false);
          }}
        />
      )}
    </>
  );
}
