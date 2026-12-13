import { useState } from "react";

import {
  Badge,
  Button,
  Card,
  Modal,
  Select,
  Textarea,
} from "../../../../components/Ui";
import {
  getOrderStatusColor,
  getOrderStatusLabel,
} from "../../../../utils/order";

/**
 * Status interno. As opções são exatamente `acoes.statusPermitidos`,
 * calculadas pelo backend (a máquina de estados não existe no React).
 */
export default function StatusPanel({ order, pending, error, onChange }) {
  const [novo, setNovo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [confirmando, setConfirmando] = useState(false);

  const permitidos = order.acoes?.statusPermitidos ?? [];
  const salvando = pending === "status";

  async function confirmar() {
    const ok = await onChange({ status: novo, observacao: observacao.trim() });

    setConfirmando(false);

    if (ok) {
      setNovo("");
      setObservacao("");
    }
  }

  return (
    <Card className="admin-order-card">
      <Card.Content>
        <h2 className="admin-order-card-titulo">Status interno</h2>

        <div className="admin-order-status-atual">
          <span>Atual</span>
          <Badge color={getOrderStatusColor(order.status)} variant="outlined">
            {getOrderStatusLabel(order.status)}
          </Badge>
        </div>

        {permitidos.length ? (
          <div className="admin-order-form">
            <Select
              aria-label="Novo status"
              placeholder="Selecione o novo status"
              options={permitidos.map((value) => ({
                value,
                label: getOrderStatusLabel(value),
              }))}
              value={novo}
              onChange={(event) => setNovo(event.target.value)}
              fullWidth
            />

            <Textarea
              aria-label="Observação interna (opcional)"
              placeholder="Observação interna (opcional)"
              rows={2}
              maxLength={500}
              value={observacao}
              onChange={(event) => setObservacao(event.target.value)}
              fullWidth
            />

            <Button
              onClick={() => setConfirmando(true)}
              disabled={!novo || Boolean(pending)}
              loading={salvando}
            >
              Alterar status
            </Button>
          </div>
        ) : (
          <p className="admin-order-nota">
            Nenhuma alteração de status disponível para este pedido.
          </p>
        )}

        {error?.action === "status" && (
          <p className="admin-order-erro" role="alert">
            {error.mensagem}
          </p>
        )}
      </Card.Content>

      <Modal
        open={confirmando}
        onClose={() => !salvando && setConfirmando(false)}
        title="Confirmar alteração de status"
        width={440}
      >
        <p className="admin-order-modal-texto">
          Alterar o status de{" "}
          <strong>{getOrderStatusLabel(order.status)}</strong> para{" "}
          <strong>{getOrderStatusLabel(novo)}</strong>?
        </p>

        {novo === "PAID" && (
          <p className="admin-order-nota">
            O pagamento também será registrado como pago.
          </p>
        )}

        <div className="admin-order-modal-acoes">
          <Button
            variant="outlined"
            onClick={() => setConfirmando(false)}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button onClick={confirmar} loading={salvando} disabled={salvando}>
            Confirmar
          </Button>
        </div>
      </Modal>
    </Card>
  );
}
