import {
  Button,
  EmptyState,
  Modal,
  Skeleton,
  SkeletonRegion,
} from "../../../../components/Ui";

import useStockMovements from "../../../../hooks/useStockMovements";
import { stockActionError } from "../../../../hooks/useStock";
import { formatOrderDate } from "../../../../utils/order";
import { rotuloTamanho } from "../../../../utils/sizeRules";

// Tipos gravados no backend (inclui os que esta tela não cria, como venda)
const TIPO_LABELS = {
  ENTRY: "Entrada",
  EXIT: "Saída",
  ADJUSTMENT: "Ajuste",
  SALE: "Venda",
  RETURN: "Devolução",
  CANCELED_ORDER: "Pedido cancelado",
};

/** Histórico de movimentações de um tamanho (somente leitura). */
export default function StockHistory({ item, onClose }) {
  const { items, total, loading, error, hasMore, loadMore, reload } =
    useStockMovements(item.variantSizeId);

  let content;

  if (loading && !items.length) {
    content = (
      <SkeletonRegion label="Carregando histórico...">
        <Skeleton variant="rect" height={160} radius={10} />
      </SkeletonRegion>
    );
  } else if (error && !items.length) {
    content = (
      <EmptyState
        title={stockActionError(error)}
        action={<Button onClick={reload}>Tentar novamente</Button>}
      />
    );
  } else if (!items.length) {
    content = (
      <p className="admin-stock-vazio">
        Nenhuma movimentação registrada para este tamanho.
      </p>
    );
  } else {
    content = (
      <>
        <div className="entity-table-wrapper">
          <table className="entity-table admin-stock-historico">
            <thead>
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th className="admin-stock-num">Variação</th>
                <th className="admin-stock-num">Antes</th>
                <th className="admin-stock-num">Depois</th>
                <th>Observação</th>
                <th>Responsável</th>
              </tr>
            </thead>

            <tbody>
              {items.map((mov) => (
                <tr key={mov.id}>
                  <td>{formatOrderDate(mov.createdAt, { withTime: true })}</td>
                  <td>{TIPO_LABELS[mov.tipo] ?? mov.tipo}</td>
                  <td
                    className={`admin-stock-num ${
                      mov.quantidade > 0 ? "is-positivo" : "is-negativo"
                    }`}
                  >
                    {mov.quantidade > 0 ? `+${mov.quantidade}` : mov.quantidade}
                  </td>
                  <td className="admin-stock-num">{mov.quantidadeAntes}</td>
                  <td className="admin-stock-num">{mov.quantidadeDepois}</td>
                  <td className="admin-stock-obs">
                    {mov.observacao || "—"}
                    {mov.referencia && (
                      <span className="admin-stock-sub">
                        Ref.: {mov.referencia}
                      </span>
                    )}
                  </td>
                  <td className="admin-stock-obs">
                    {mov.registradoPor ||
                      (mov.tipo === "SALE" ? "Venda (pedido)" : "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="admin-stock-contagem">
          {items.length} de {total} movimentações
        </p>

        {hasMore && (
          <Button variant="outlined" onClick={loadMore} loading={loading}>
            Carregar mais
          </Button>
        )}
      </>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Histórico — ${item.produto.nome} · Tam. ${rotuloTamanho(item.tamanho)}`}
      width={900}
    >
      <div className="admin-stock-historico-corpo">{content}</div>
    </Modal>
  );
}
