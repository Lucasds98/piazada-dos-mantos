import { useMemo, useState } from "react";

import {
  Button,
  Card,
  EmptyState,
  Select,
  Skeleton,
} from "../../../components/Ui";
import { EntitySearch } from "../../../components/Entity";

import useOrders from "../../../hooks/useOrders";
import { getOrderLoadError, getOrderStatusLabel } from "../../../utils/order";

import OrdersTable from "./components/OrdersTable";

import "./Orders.css";

const normalize = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Admin de pedidos: lista com busca e filtros feitos no navegador sobre os
 * pedidos carregados (a API ainda não tem filtros nem paginação).
 */
export default function Orders() {
  const { orders, total, loading, error, reload } = useOrders();

  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("");
  const [etapa, setEtapa] = useState("");

  // Opções a partir dos próprios dados (nada de listas fixas no frontend)
  const statusOptions = useMemo(
    () =>
      [...new Set(orders.map((order) => order.status))].map((value) => ({
        value,
        label: getOrderStatusLabel(value),
      })),
    [orders]
  );

  const etapaOptions = useMemo(() => {
    const unicos = new Map();

    orders.forEach((order) => {
      const atual = order.acompanhamentoAtual;
      if (atual) unicos.set(atual.evento, atual.rotulo);
    });

    return [...unicos].map(([value, label]) => ({ value, label }));
  }, [orders]);

  const filtrados = useMemo(() => {
    const termo = normalize(busca.trim());

    return orders.filter((order) => {
      if (status && order.status !== status) return false;
      if (etapa && order.acompanhamentoAtual?.evento !== etapa) return false;
      if (!termo) return true;

      return [
        order.codigo,
        order.codigoAcompanhamento,
        order.cliente?.nome,
        order.cliente?.email,
      ].some((campo) => normalize(campo).includes(termo));
    });
  }, [orders, busca, status, etapa]);

  const temFiltro = Boolean(busca.trim() || status || etapa);

  function limparFiltros() {
    setBusca("");
    setStatus("");
    setEtapa("");
  }

  let content;

  if (loading) {
    content = (
      <div className="admin-orders-skeleton" aria-busy="true">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} variant="rect" height={52} radius={10} />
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
        title="Nenhum pedido ainda."
        description="Os pedidos aparecem aqui assim que os clientes finalizarem compras."
      />
    );
  } else if (!filtrados.length) {
    content = (
      <EmptyState
        title="Nenhum pedido encontrado com esses filtros."
        action={<Button onClick={limparFiltros}>Limpar filtros</Button>}
      />
    );
  } else {
    content = <OrdersTable orders={filtrados} />;
  }

  return (
    <Card>
      <Card.Content>
        <div className="entity-title">
          <h1>Pedidos</h1>

          <p>Acompanhe e gerencie os pedidos da loja.</p>
        </div>

        <div className="admin-orders-toolbar">
          <div className="admin-orders-busca">
            <EntitySearch
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Pedido, PIAZADA# ou cliente..."
            />
          </div>

          <Select
            aria-label="Filtrar por status"
            placeholder="Todos os status"
            options={statusOptions}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />

          <Select
            aria-label="Filtrar por etapa"
            placeholder="Todas as etapas"
            options={etapaOptions}
            value={etapa}
            onChange={(event) => setEtapa(event.target.value)}
          />
        </div>

        {!loading && !error && orders.length > 0 && (
          <p className="admin-orders-contagem" aria-live="polite">
            {temFiltro
              ? `${filtrados.length} de ${total} pedidos`
              : `${total} ${total === 1 ? "pedido" : "pedidos"}`}
          </p>
        )}

        {content}
      </Card.Content>
    </Card>
  );
}
