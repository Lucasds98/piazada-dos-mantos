import { useState } from "react";

import { Button, Input, Modal, Textarea } from "../../../../components/Ui";
import { rotuloTamanho } from "../../../../utils/sizeRules";

const TIPOS = [
  {
    value: "ENTRY",
    label: "Entrada",
    campo: "Quantidade a adicionar",
    ajuda: "Soma ao estoque atual.",
  },
  {
    value: "EXIT",
    label: "Saída",
    campo: "Quantidade a retirar",
    ajuda: "Subtrai do estoque atual.",
  },
  {
    value: "ADJUSTMENT",
    label: "Ajuste",
    campo: "Novo estoque",
    ajuda: "Define o total do estoque.",
  },
];

/**
 * Entrada, saída ou ajuste de um tamanho. A prévia mostra o efeito antes de
 * confirmar; o backend é quem valida e aplica (com a linha bloqueada).
 */
export default function StockMovementModal({
  item,
  saving,
  onClose,
  onConfirm,
}) {
  const [tipo, setTipo] = useState("ENTRY");
  const [valor, setValor] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState(null);

  const config = TIPOS.find((opcao) => opcao.value === tipo);
  const quantidade = valor === "" ? null : Number(valor);
  const valido = Number.isInteger(quantidade) && quantidade >= 0;

  // Prévia (o backend recalcula com o valor atual travado)
  let novo = null;
  if (valido) {
    if (tipo === "ENTRY") novo = item.quantidade + quantidade;
    if (tipo === "EXIT") novo = item.quantidade - quantidade;
    if (tipo === "ADJUSTMENT") novo = quantidade;
  }
  const diferenca = novo === null ? null : novo - item.quantidade;

  let aviso = null;
  if (valido && tipo !== "ADJUSTMENT" && quantidade < 1) {
    aviso = "Informe uma quantidade maior que zero.";
  } else if (valido && tipo === "EXIT" && quantidade > item.disponivel) {
    aviso = `Estoque disponível insuficiente: disponível ${item.disponivel}.`;
  } else if (valido && tipo === "ADJUSTMENT" && quantidade < item.reservado) {
    aviso = `O novo estoque não pode ser menor que o reservado (${item.reservado}).`;
  }

  const podeConfirmar = valido && !aviso && !saving;

  // Movimentação inválida: a prévia não mostra um total impossível
  if (aviso) {
    novo = null;
  }
  const diferencaExibida = aviso ? null : diferenca;

  async function confirmar(event) {
    event.preventDefault();
    if (!podeConfirmar) return;

    setErro(null);
    const mensagem = await onConfirm({
      tipo,
      quantidade,
      observacao: observacao.trim(),
    });

    if (mensagem) setErro(mensagem);
  }

  return (
    <Modal open onClose={onClose} title="Movimentar estoque" width={520}>
      <form className="admin-stock-form" onSubmit={confirmar}>
        <p className="admin-stock-alvo">
          <strong>{item.produto.nome}</strong>
          <span>
            {item.variante.nome} · Tam. {rotuloTamanho(item.tamanho)}
            {item.sku ? ` · SKU ${item.sku}` : ""}
          </span>
        </p>

        <div
          className="admin-stock-tipos"
          role="radiogroup"
          aria-label="Tipo de movimentação"
        >
          {TIPOS.map((opcao) => (
            <label
              key={opcao.value}
              className={`admin-stock-tipo${
                tipo === opcao.value ? " is-selected" : ""
              }`}
            >
              <input
                type="radio"
                name="admin-stock-tipo"
                value={opcao.value}
                checked={tipo === opcao.value}
                onChange={() => {
                  setTipo(opcao.value);
                  setErro(null);
                }}
              />
              {opcao.label}
            </label>
          ))}
        </div>

        <Input
          label={config.campo}
          aria-label={config.campo}
          type="number"
          min={0}
          step={1}
          value={valor}
          onChange={(event) => {
            setValor(event.target.value);
            setErro(null);
          }}
          helperText={config.ajuda}
          fullWidth
        />

        <dl className="admin-stock-previa" aria-live="polite">
          <div>
            <dt>Estoque atual</dt>
            <dd>{item.quantidade}</dd>
          </div>
          <div>
            <dt>Reservado</dt>
            <dd>{item.reservado}</dd>
          </div>
          <div>
            <dt>Disponível</dt>
            <dd>{item.disponivel}</dd>
          </div>
          <div className="admin-stock-previa-novo">
            <dt>Novo estoque</dt>
            <dd data-testid="admin-stock-novo">{novo ?? "—"}</dd>
          </div>
          <div>
            <dt>Diferença</dt>
            <dd
              data-testid="admin-stock-diferenca"
              className={
                diferencaExibida > 0
                  ? "is-positivo"
                  : diferencaExibida < 0
                    ? "is-negativo"
                    : ""
              }
            >
              {diferencaExibida === null
                ? "—"
                : diferencaExibida > 0
                  ? `+${diferencaExibida}`
                  : String(diferencaExibida)}
            </dd>
          </div>
        </dl>

        <Textarea
          aria-label="Observação (opcional)"
          placeholder="Observação (opcional)"
          rows={2}
          maxLength={500}
          value={observacao}
          onChange={(event) => setObservacao(event.target.value)}
          fullWidth
        />

        {aviso && (
          <p className="admin-stock-aviso" role="status">
            {aviso}
          </p>
        )}

        {erro && (
          <p className="admin-stock-erro" role="alert">
            {erro}
          </p>
        )}

        <div className="admin-stock-modal-acoes">
          <Button
            type="button"
            variant="outlined"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={!podeConfirmar} loading={saving}>
            Confirmar {config.label.toLowerCase()}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
