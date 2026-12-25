import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";

import {
  Button,
  Card,
  EmptyState,
  Pagination,
  Select,
  Skeleton,
  SkeletonRegion,
} from "../../../components/Ui";
import { EntitySearch } from "../../../components/Entity";

import useOrders from "../../../hooks/useOrders";
import { getOrderLoadError } from "../../../utils/order";

import OrdersTable from "./components/OrdersTable";

import "./Orders.css";

export const ADMIN_ORDERS_PER_PAGE = 20;

// Espera o administrador parar de digitar antes de buscar
const BUSCA_DELAY_MS = 400;

// Mesmo limite do backend (ListOrdersQueryDto)
const BUSCA_MAX_LENGTH = 100;

// Filtro de pagamento que exige tratamento manual (atencaoPagamento=true)
const ATENCAO_OPCOES = [{ value: "true", label: "Requer tratamento manual" }];

/**
 * Admin de pedidos: busca, filtros e paginação feitos no backend
 * (GET /orders?pagina&porPagina&status&etapa&busca&atencaoPagamento). As
 * opções de status e etapa vêm do backend. Pedidos cujo pagamento exige
 * tratamento manual (ex.: pago depois do cancelamento) geram um aviso no
 * topo, com atalho para o filtro.
 */
export default function Orders() {
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [status, setStatus] = useState("");
  const [etapa, setEtapa] = useState("");
  const [atencao, setAtencao] = useState("");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    const termo = busca.trim();
    if (termo === buscaAplicada) return undefined;

    const timer = setTimeout(() => {
      setBuscaAplicada(termo);
      setPagina(1);
    }, BUSCA_DELAY_MS);

    return () => clearTimeout(timer);
  }, [busca, buscaAplicada]);

  // Filtro novo: volta para a primeira página na mesma atualização
  function filtrarPor(setter) {
    return (event) => {
      setter(event.target.value);
      setPagina(1);
    };
  }

  const {
    orders,
    total,
    totalPaginas,
    filtros,
    atencaoPagamentoTotal,
    loading,
    refreshing,
    error,
    reload,
  } = useOrders({
    pagina,
    porPagina: ADMIN_ORDERS_PER_PAGE,
    status,
    etapa,
    busca: buscaAplicada,
    atencaoPagamento: atencao,
  });

  const temFiltro = Boolean(buscaAplicada || status || etapa || atencao);

  function verPedidosComAtencao() {
    setAtencao("true");
    setPagina(1);
  }

  function limparFiltros() {
    setBusca("");
    setBuscaAplicada("");
    setStatus("");
    setEtapa("");
    setAtencao("");
    setPagina(1);
  }

  // Mesmo skeleton de antes, agora anunciado a leitores de tela
  const skeleton = (
    <SkeletonRegion
      label="Carregando pedidos..."
      className="admin-orders-skeleton"
    >
      {[1, 2, 3, 4].map((item) => (
        <Skeleton key={item} variant="rect" height={52} radius={10} />
      ))}
    </SkeletonRegion>
  );

  // Troca de página/filtro → skeleton só no lugar da tabela (filtros,
  // aviso de atenção e paginação ficam); recarga dos mesmos dados →
  // tabela esmaecida
  const trocandoConsulta = loading && !refreshing;

  let content;

  if (trocandoConsulta && !orders.length) {
    content = skeleton;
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
  } else if (!orders.length && !temFiltro) {
    content = (
      <EmptyState
        title="Nenhum pedido ainda."
        description="Os pedidos aparecem aqui assim que os clientes finalizarem compras."
      />
    );
  } else if (!orders.length) {
    content = (
      <EmptyState
        title="Nenhum pedido encontrado com esses filtros."
        action={<Button onClick={limparFiltros}>Limpar filtros</Button>}
      />
    );
  } else {
    content = (
      <div
        className={refreshing ? "admin-orders-resultado--carregando" : ""}
        aria-busy={refreshing}
      >
        {trocandoConsulta ? skeleton : <OrdersTable orders={orders} />}

        <Pagination
          className="admin-orders-paginacao"
          page={pagina}
          totalPages={totalPaginas}
          onChange={setPagina}
        />
      </div>
    );
  }

  return (
    <Card>
      <Card.Content>
        <div className="entity-title">
          <h1>Pedidos</h1>

          <p>Acompanhe e gerencie os pedidos da loja.</p>
        </div>

        {atencaoPagamentoTotal > 0 && (
          <div
            className="admin-order-atencao admin-orders-atencao"
            role="status"
            data-testid="admin-orders-atencao-pagamento"
          >
            <CircleAlert size={18} aria-hidden="true" />
            <p>
              <strong>
                {atencaoPagamentoTotal}{" "}
                {atencaoPagamentoTotal === 1
                  ? "pedido com pagamento que requer"
                  : "pedidos com pagamento que requerem"}{" "}
                tratamento manual.
              </strong>{" "}
              Ex.: pagamento confirmado depois do cancelamento. Estornos são
              feitos no aplicativo ou na Conta Web da InfinitePay.
            </p>
            {!atencao && (
              <Button size="sm" onClick={verPedidosComAtencao}>
                Ver pedidos
              </Button>
            )}
          </div>
        )}

        <div className="admin-orders-toolbar">
          <div className="admin-orders-busca">
            <EntitySearch
              value={busca}
              onChange={(event) =>
                setBusca(event.target.value.slice(0, BUSCA_MAX_LENGTH))
              }
              placeholder="Pedido, PIAZADA# ou cliente..."
            />
          </div>

          <Select
            aria-label="Filtrar por status"
            placeholder="Todos os status"
            options={filtros?.status ?? []}
            value={status}
            onChange={filtrarPor(setStatus)}
          />

          <Select
            aria-label="Filtrar por etapa"
            placeholder="Todas as etapas"
            options={filtros?.etapas ?? []}
            value={etapa}
            onChange={filtrarPor(setEtapa)}
          />

          <Select
            aria-label="Filtrar por pagamento"
            placeholder="Todos os pagamentos"
            options={ATENCAO_OPCOES}
            value={atencao}
            onChange={filtrarPor(setAtencao)}
          />
        </div>

        {!error && (orders.length > 0 || temFiltro) && (
          <p className="admin-orders-contagem" aria-live="polite">
            {total} {total === 1 ? "pedido" : "pedidos"}
            {temFiltro ? (total === 1 ? " encontrado" : " encontrados") : ""}
            {totalPaginas > 1 ? ` · página ${pagina} de ${totalPaginas}` : ""}
          </p>
        )}

        {content}
      </Card.Content>
    </Card>
  );
}
