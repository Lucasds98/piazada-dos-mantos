import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  Input,
  Select,
  Skeleton,
  SkeletonRegion,
} from "../../../components/Ui";
import { EntitySearch } from "../../../components/Entity";

import useSizes from "../../../hooks/useSizes";
import { rotuloTamanho } from "../../../utils/sizeRules";
import useStock from "../../../hooks/useStock";

import StockHistory from "./components/StockHistory";
import StockMovementModal from "./components/StockMovementModal";
import StockTable from "./components/StockTable";

import "./Stock.css";

const ENCOMENDA_OPTIONS = [
  { value: "true", label: "Aceita encomenda" },
  { value: "false", label: "Só pronta entrega" },
];

const FILTROS_INICIAIS = {
  busca: "",
  sizeId: "",
  aceitaEncomenda: "",
  semDisponivel: false,
  disponivelAte: "",
};

/** Admin de estoque: listagem consolidada, movimentações e histórico. */
export default function Stock() {
  const [filtros, setFiltros] = useState(FILTROS_INICIAIS);
  const [busca, setBusca] = useState("");
  const [movendo, setMovendo] = useState(null);
  const [historico, setHistorico] = useState(null);

  // Busca de texto com pequena espera (filtros vão para o backend)
  useEffect(() => {
    const timer = setTimeout(
      () => setFiltros((atual) => ({ ...atual, busca: busca.trim() })),
      300
    );

    return () => clearTimeout(timer);
  }, [busca]);

  const { items, total, loading, refreshing, error, saving, reload, move } =
    useStock(filtros);
  const { sizes } = useSizes();

  const tamanhoOptions = useMemo(
    () =>
      sizes.map((size) => ({
        value: String(size.id),
        label: rotuloTamanho(size),
      })),
    [sizes]
  );

  const temFiltro =
    Boolean(filtros.busca || busca.trim()) ||
    Boolean(filtros.sizeId || filtros.aceitaEncomenda) ||
    filtros.semDisponivel ||
    Boolean(filtros.disponivelAte);

  function filtrar(nome, valor) {
    setFiltros((atual) => ({ ...atual, [nome]: valor }));
  }

  function limparFiltros() {
    setBusca("");
    setFiltros(FILTROS_INICIAIS);
  }

  async function registrar(payload) {
    const {
      result,
      error: mensagem,
      ignorado,
    } = await move(movendo.variantSizeId, payload);

    if (ignorado) return null;
    if (mensagem) return mensagem;

    toast.success(
      result?.movimentacao
        ? "Movimentação registrada."
        : "O estoque já estava com esse total. Nada foi alterado.",
      { id: "stock-movement" }
    );
    setMovendo(null);
    return null;
  }

  // Primeiro carregamento ou filtros novos → skeleton (mesmo de antes, agora
  // anunciado a leitores de tela); recarga dos mesmos filtros → esmaecido
  const trocandoConsulta = loading && !refreshing;

  let content;

  if (trocandoConsulta) {
    content = (
      <SkeletonRegion
        label="Carregando estoque..."
        className="admin-stock-skeleton"
      >
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} variant="rect" height={52} radius={10} />
        ))}
      </SkeletonRegion>
    );
  } else if (error) {
    content = (
      <EmptyState
        title="Não foi possível carregar o estoque."
        description="Tente novamente em instantes."
        action={<Button onClick={reload}>Tentar novamente</Button>}
      />
    );
  } else if (!items.length) {
    content = temFiltro ? (
      <EmptyState
        title="Nenhum item encontrado com esses filtros."
        action={<Button onClick={limparFiltros}>Limpar filtros</Button>}
      />
    ) : (
      <EmptyState
        title="Nenhum tamanho cadastrado."
        description="Cadastre ofertas e tamanhos nos produtos para controlar o estoque."
      />
    );
  } else {
    content = (
      <div
        className={refreshing ? "admin-stock-resultado--carregando" : ""}
        aria-busy={refreshing}
      >
        <StockTable
          items={items}
          onMove={setMovendo}
          onHistory={setHistorico}
        />
      </div>
    );
  }

  return (
    <Card>
      <Card.Content>
        <div className="entity-title">
          <h1>Estoque</h1>

          <p>
            Entradas, saídas e ajustes do estoque físico por tamanho. Com
            estoque, o tamanho é vendido como pronta entrega; sem estoque, sob
            encomenda se aceitar encomenda.
          </p>
        </div>

        <div className="admin-stock-toolbar">
          <div className="admin-stock-busca">
            <EntitySearch
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Produto, variante ou SKU..."
            />
          </div>

          <Select
            aria-label="Filtrar por tamanho"
            placeholder="Todos os tamanhos"
            options={tamanhoOptions}
            value={filtros.sizeId}
            onChange={(event) => filtrar("sizeId", event.target.value)}
          />

          <Select
            aria-label="Filtrar por encomenda"
            placeholder="Encomenda: todos"
            options={ENCOMENDA_OPTIONS}
            value={filtros.aceitaEncomenda}
            onChange={(event) => filtrar("aceitaEncomenda", event.target.value)}
          />
        </div>

        <div className="admin-stock-toolbar admin-stock-toolbar--extra">
          <Checkbox
            label="Somente sem disponível"
            checked={filtros.semDisponivel}
            onChange={(event) => filtrar("semDisponivel", event.target.checked)}
          />

          <div className="admin-stock-baixo">
            <span>Disponível baixo: até</span>
            <Input
              aria-label="Disponível baixo: até"
              type="number"
              min={1}
              placeholder="—"
              value={filtros.disponivelAte}
              onChange={(event) =>
                filtrar("disponivelAte", event.target.value.replace(/\D/g, ""))
              }
            />
          </div>
        </div>

        {!error && (
          <p className="admin-stock-contagem" aria-live="polite">
            {/* O total continua visível; "atualizando" só complementa */}
            {`${total} ${total === 1 ? "tamanho" : "tamanhos"}`}
            {loading ? " · Atualizando..." : ""}
          </p>
        )}

        {content}
      </Card.Content>

      {movendo && (
        <StockMovementModal
          item={movendo}
          saving={saving}
          onClose={() => !saving && setMovendo(null)}
          onConfirm={registrar}
        />
      )}

      {historico && (
        <StockHistory item={historico} onClose={() => setHistorico(null)} />
      )}
    </Card>
  );
}
