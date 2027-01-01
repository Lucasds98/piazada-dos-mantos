import { Badge } from "../../../../components/Ui";
import { getVariantLabel } from "../../../../utils/cartItem";
import { rotuloTamanho } from "../../../../utils/sizeRules";
import { PRONTA_ENTREGA, SOB_ENCOMENDA } from "../../../../utils/saleMode";

// Modo atual na loja (calculado no backend: estoque + aceita encomenda)
const MODO = {
  [PRONTA_ENTREGA]: { label: "Pronta entrega", color: "success" },
  [SOB_ENCOMENDA]: { label: "Sob encomenda", color: "secondary" },
  ESGOTADO: { label: "Esgotado", color: "warning" },
};

/** Estoque físico por tamanho; `modo` e `aceitaEncomenda` vêm do backend. */
export default function StockTable({ items, onMove, onHistory }) {
  return (
    <div className="entity-table-wrapper">
      <table className="entity-table admin-stock-table">
        <thead>
          <tr>
            <th>Produto / oferta</th>
            <th>Tamanho</th>
            <th>SKU</th>
            <th>Na loja</th>
            <th className="admin-stock-num">Estoque</th>
            <th className="admin-stock-num">Reservado</th>
            <th className="admin-stock-num">Disponível</th>
            <th aria-label="Ações" />
          </tr>
        </thead>

        <tbody>
          {items.map((item) => {
            // O rótulo já traz o modelo; o nome só entra se acrescentar algo
            const rotulo = getVariantLabel(item.variante);
            const nomeOferta = rotulo.startsWith(item.variante.nome)
              ? rotulo
              : [item.variante.nome, rotulo].filter(Boolean).join(" · ");

            return (
              <tr key={item.variantSizeId}>
                <td>
                  <span
                    className="admin-stock-produto"
                    title={item.produto.nome}
                  >
                    {item.produto.nome}
                  </span>
                  <span className="admin-stock-sub" title={nomeOferta}>
                    {nomeOferta}
                    {!item.variante.ativo && " · inativa"}
                  </span>
                </td>

                <td>{rotuloTamanho(item.tamanho)}</td>

                <td>
                  <span
                    className="admin-stock-sku"
                    title={item.sku ?? undefined}
                  >
                    {item.sku || "—"}
                  </span>
                </td>

                <td>
                  <Badge
                    color={(MODO[item.modo] ?? MODO.ESGOTADO).color}
                    size="sm"
                  >
                    {(MODO[item.modo] ?? MODO.ESGOTADO).label}
                  </Badge>
                  {item.aceitaEncomenda && (
                    <small className="admin-stock-encomenda">
                      Aceita encomenda
                    </small>
                  )}
                </td>

                <td className="admin-stock-num">{item.quantidade}</td>
                <td className="admin-stock-num">{item.reservado}</td>
                <td
                  className={`admin-stock-num admin-stock-disponivel${
                    item.disponivel === 0 ? " is-zero" : ""
                  }`}
                >
                  {item.disponivel}
                </td>

                <td>
                  <div className="admin-stock-acoes">
                    <button
                      type="button"
                      className="admin-stock-acao admin-stock-acao--primaria"
                      onClick={() => onMove(item)}
                      aria-label={`Movimentar ${item.produto.nome} ${rotuloTamanho(item.tamanho)}`}
                    >
                      Movimentar
                    </button>

                    <button
                      type="button"
                      className="admin-stock-acao"
                      onClick={() => onHistory(item)}
                      aria-label={`Histórico de ${item.produto.nome} ${rotuloTamanho(item.tamanho)}`}
                    >
                      Histórico
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
