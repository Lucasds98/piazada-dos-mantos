import { useMemo } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { Link, useSearchParams } from "react-router-dom";

import { Button, Skeleton, SkeletonRegion } from "../../../components/Ui";
import useDashboardOrders from "../../../hooks/useDashboardOrders";
import useStock from "../../../hooks/useStock";
import { formatMoney } from "../../../utils/cartItem";
import {
  PERIODO_PADRAO,
  calcularIntervalo,
  evolucaoVendas,
  formatarNumero,
  maisVendidos,
  resumirEstoque,
  resumirPeriodo,
} from "../../../utils/dashboard";

import AlertasEstoque from "./components/AlertasEstoque";
import FiltroPeriodo from "./components/FiltroPeriodo";
import GraficoVendas from "./components/GraficoVendas";
import Indicador from "./components/Indicador";
import MaisVendidos from "./components/MaisVendidos";

import "./dashboard.css";

const inteiro = (valor) => formatarNumero(Math.round(valor));

function textoComparacao({ periodo, dias }) {
  if (periodo === "tudo") return null;
  if (periodo === "hoje") return "ontem, o dia inteiro";

  return dias === 1 ? "o dia anterior" : `os ${dias} dias anteriores`;
}

/**
 * Dashboard: só leitura, com GET /orders e GET /stock. O que cada indicador
 * considera (e o que a API ainda não permite) está em docs/admin-redesign.md.
 */
export default function AdminDashboard() {
  const [params, setParams] = useSearchParams();

  const periodo = params.get("periodo") ?? PERIODO_PADRAO;
  const de = params.get("de");
  const ate = params.get("ate");
  // Muda à meia-noite, para "Hoje" não ficar preso ao dia em que a aba abriu
  const hoje = new Date().toDateString();

  const intervalo = useMemo(
    () => calcularIntervalo({ periodo, de, ate }, new Date(hoje)),
    [periodo, de, ate, hoje]
  );

  const pedidos = useDashboardOrders(intervalo.anterior?.getTime() ?? null);
  const estoque = useStock();

  const dados = useMemo(
    () =>
      pedidos.ready
        ? {
            ...resumirPeriodo(pedidos.orders, intervalo),
            evolucao: evolucaoVendas(pedidos.orders, intervalo),
            ranking: maisVendidos(pedidos.orders, intervalo),
          }
        : null,
    [pedidos.ready, pedidos.orders, intervalo]
  );
  const resumoEstoque = useMemo(
    () => resumirEstoque(estoque.items),
    [estoque.items]
  );

  const atualizando = pedidos.loading || estoque.loading;

  function mudarPeriodo(novo) {
    setParams(novo, { replace: true });
  }

  function atualizar() {
    pedidos.reload();
    estoque.reload();
  }

  return (
    <div className="admin-dashboard">
      <header className="painel-topo">
        <div>
          <h1>Dashboard</h1>
          <p>Vendas e estoque da loja.</p>
        </div>

        <div className="painel-topo__atualizar">
          {pedidos.updatedAt && (
            <span>
              Pedidos lidos às{" "}
              {pedidos.updatedAt.toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
          <button type="button" onClick={atualizar} disabled={atualizando}>
            <FiRefreshCw aria-hidden="true" />
            {atualizando ? "Atualizando..." : "Atualizar"}
          </button>
        </div>
      </header>

      <FiltroPeriodo intervalo={intervalo} onChange={mudarPeriodo} />

      {dados ? (
        <Vendas
          dados={dados}
          intervalo={intervalo}
          falhou={Boolean(pedidos.error)}
          atualizando={pedidos.loading}
        />
      ) : pedidos.error ? (
        <Falha
          titulo="Não foi possível carregar os pedidos."
          onRetry={pedidos.reload}
        />
      ) : (
        <SkeletonRegion
          label="Carregando indicadores..."
          className="painel-grade"
        >
          <Skeleton variant="rect" height={190} radius={16} />
          <Skeleton variant="rect" height={190} radius={16} />
          <Skeleton variant="rect" height={190} radius={16} />
          <Skeleton
            className="painel-largo"
            variant="rect"
            height={380}
            radius={16}
          />
        </SkeletonRegion>
      )}

      <div className="painel-dupla">
        {dados && (
          <section className="painel-cartao">
            <h2>Produtos mais vendidos</h2>
            <p className="painel-cartao__detalhe">
              {dados.ranking.unidades
                ? `${formatarNumero(dados.ranking.unidades)} unidades vendidas no período`
                : "Em unidades, no período"}
            </p>

            {dados.ranking.itens.length ? (
              <MaisVendidos itens={dados.ranking.itens} />
            ) : (
              <p className="painel-vazio">Nenhum produto vendido no período.</p>
            )}
          </section>
        )}

        <section className="painel-cartao" aria-busy={estoque.loading}>
          <h2>Estoque baixo e zerado</h2>
          <p className="painel-cartao__detalhe">
            Situação atual por tamanho; não muda com o período
          </p>

          {estoque.error ? (
            <Falha
              titulo="Não foi possível carregar o estoque."
              onRetry={estoque.reload}
            />
          ) : estoque.loading && !estoque.refreshing ? (
            <SkeletonRegion label="Carregando estoque...">
              <Skeleton variant="rect" height={220} radius={10} />
            </SkeletonRegion>
          ) : resumoEstoque.total ? (
            <AlertasEstoque resumo={resumoEstoque} />
          ) : (
            <p className="painel-vazio">Nenhum tamanho cadastrado.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function Vendas({ dados, intervalo, falhou, atualizando }) {
  const { atual, anterior, evolucao } = dados;
  const comparacao = textoComparacao(intervalo);
  // Período novo = colunas sobem de novo; atualizar os dados não repete
  const chave = `${intervalo.periodo}-${intervalo.inicio?.getTime()}-${intervalo.fim.getTime()}`;

  return (
    <div className="painel-grade" aria-busy={atualizando}>
      {falhou && (
        <p className="painel-aviso painel-largo" role="alert">
          Não foi possível atualizar os pedidos. Os números são da última
          leitura.
        </p>
      )}

      <Indicador
        destaque
        titulo="Faturamento"
        valor={atual.faturamento}
        formatar={formatMoney}
        anterior={anterior?.faturamento}
        comparacao={comparacao}
      >
        <p className="painel-cartao__detalhe">
          {atual.vendas === 1
            ? "1 venda paga, com frete"
            : `${formatarNumero(atual.vendas)} vendas pagas, com frete`}
        </p>
      </Indicador>

      <Indicador
        titulo="Pedidos"
        valor={atual.pedidos}
        formatar={inteiro}
        anterior={anterior?.pedidos}
        comparacao={comparacao}
      >
        <Situacao resumo={atual} />
      </Indicador>

      <Indicador
        titulo="Ticket médio"
        valor={atual.ticketMedio}
        formatar={formatMoney}
        anterior={anterior?.ticketMedio}
        comparacao={atual.ticketMedio === null ? null : comparacao}
      >
        <p className="painel-cartao__detalhe">Faturamento por venda paga</p>
      </Indicador>

      <section className="painel-cartao painel-largo">
        <h2>Evolução das vendas</h2>
        <p className="painel-cartao__detalhe">
          Faturamento em reais, por {evolucao.unidade} em que o pedido foi feito
        </p>

        {atual.vendas ? (
          <GraficoVendas
            key={chave}
            pontos={evolucao.pontos}
            unidade={evolucao.unidade}
          />
        ) : (
          <p className="painel-vazio">Nenhuma venda paga no período.</p>
        )}
      </section>

      {atual.pagosEncerrados > 0 && (
        <p className="painel-aviso painel-largo">
          {atual.pagosEncerrados === 1
            ? "1 pedido cancelado ou reembolsado consta como pago e ficou"
            : `${atual.pagosEncerrados} pedidos cancelados ou reembolsados constam como pagos e ficaram`}{" "}
          fora do faturamento. <Link to="/admin/orders">Conferir pedidos</Link>
        </p>
      )}
    </div>
  );
}

function Situacao({ resumo }) {
  const partes = [
    ["pagos", "Pagos", resumo.vendas],
    ["aguardando", "Aguardando", resumo.aguardando],
    ["encerrados", "Cancelados ou reembolsados", resumo.encerrados],
  ];

  return (
    <div className="painel-situacao">
      {resumo.pedidos > 0 && (
        <div className="painel-situacao__barra" aria-hidden="true">
          {partes.map(
            ([chave, , total]) =>
              total > 0 && (
                <i
                  key={chave}
                  className={`painel-situacao--${chave}`}
                  style={{ flexGrow: total }}
                />
              )
          )}
        </div>
      )}

      <ul>
        {partes.map(([chave, rotulo, total]) => (
          <li key={chave}>
            <i className={`painel-situacao--${chave}`} aria-hidden="true" />
            {rotulo} <strong>{formatarNumero(total)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Falha({ titulo, onRetry }) {
  return (
    <div className="painel-falha" role="alert">
      <p>{titulo} Tente novamente em instantes.</p>
      <Button onClick={onRetry}>Tentar novamente</Button>
    </div>
  );
}
