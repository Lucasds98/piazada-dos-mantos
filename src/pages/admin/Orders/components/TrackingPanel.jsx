import { useState } from "react";

import {
  Button,
  Card,
  Modal,
  Select,
  Textarea,
} from "../../../../components/Ui";
import OrderTracking from "../../../PedidoDetalhe/components/OrderTracking";

/**
 * Acompanhamento Piazada no admin: a mesma timeline do cliente
 * (OrderTracking, com o responsável de cada etapa) + controles. As próximas
 * etapas são as `futura` resolvidas pelo backend.
 */
export default function TrackingPanel({
  order,
  pending,
  error,
  onRegister,
  onCorrect,
}) {
  const [evento, setEvento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const [correcao, setCorrecao] = useState("");

  const acompanhamento = order.acompanhamento;
  const futuras = (acompanhamento?.etapas ?? []).filter(
    (etapa) => etapa.estado === "futura"
  );
  const podeRegistrar = order.acoes?.podeRegistrarEtapa && futuras.length > 0;
  const atual = acompanhamento?.atual;
  const escolhida = futuras.find((etapa) => etapa.evento === evento);

  async function registrar() {
    const ok = await onRegister({ evento, observacao: observacao.trim() });

    setConfirmando(false);

    if (ok) {
      setEvento("");
      setObservacao("");
    }
  }

  async function corrigir() {
    const ok = await onCorrect({ observacao: correcao.trim() });

    if (ok) setCorrigindo(false);
  }

  return (
    <div className="admin-order-tracking">
      <OrderTracking acompanhamento={acompanhamento} />

      <Card className="admin-order-card">
        <Card.Content>
          <h2 className="admin-order-card-titulo">Atualizar acompanhamento</h2>

          {atual && (
            <p className="admin-order-nota">
              Etapa atual: <strong>{atual.rotulo}</strong>
            </p>
          )}

          {podeRegistrar ? (
            <div className="admin-order-form">
              <Select
                aria-label="Próxima etapa"
                placeholder="Selecione a próxima etapa"
                options={futuras.map((etapa) => ({
                  value: etapa.evento,
                  label: etapa.rotulo,
                }))}
                value={evento}
                onChange={(event) => setEvento(event.target.value)}
                fullWidth
              />

              <Textarea
                aria-label="Observação para o cliente (opcional)"
                placeholder="Observação para o cliente (opcional)"
                rows={2}
                maxLength={500}
                value={observacao}
                onChange={(event) => setObservacao(event.target.value)}
                fullWidth
              />

              <Button
                onClick={() => setConfirmando(true)}
                disabled={!evento || Boolean(pending)}
                loading={pending === "etapa"}
              >
                Registrar etapa
              </Button>
            </div>
          ) : (
            <p className="admin-order-nota">
              Este pedido não aceita novas etapas de acompanhamento.
            </p>
          )}

          {order.acoes?.podeCorrigirUltima && atual && (
            <Button
              variant="outlined"
              onClick={() => {
                setCorrecao(atual.observacao ?? "");
                setCorrigindo(true);
              }}
              disabled={Boolean(pending)}
            >
              Corrigir observação da etapa atual
            </Button>
          )}

          {(error?.action === "etapa" || error?.action === "correcao") &&
            !corrigindo && (
              <p className="admin-order-erro" role="alert">
                {error.mensagem}
              </p>
            )}
        </Card.Content>
      </Card>

      <Modal
        open={confirmando}
        onClose={() => pending !== "etapa" && setConfirmando(false)}
        title="Registrar etapa"
        width={460}
      >
        <p className="admin-order-modal-texto">
          Registrar <strong>{escolhida?.rotulo}</strong> no acompanhamento?
        </p>
        <p className="admin-order-nota">
          A etapa não pode ser desfeita e o cliente será avisado por e-mail.
        </p>
        {observacao.trim() && (
          <blockquote className="admin-order-citacao">
            {observacao.trim()}
          </blockquote>
        )}

        <div className="admin-order-modal-acoes">
          <Button
            variant="outlined"
            onClick={() => setConfirmando(false)}
            disabled={pending === "etapa"}
          >
            Cancelar
          </Button>
          <Button
            onClick={registrar}
            loading={pending === "etapa"}
            disabled={pending === "etapa"}
          >
            Registrar
          </Button>
        </div>
      </Modal>

      <Modal
        open={corrigindo}
        onClose={() => pending !== "correcao" && setCorrigindo(false)}
        title="Corrigir observação"
        width={460}
      >
        <p className="admin-order-nota">
          Corrige somente a observação de <strong>{atual?.rotulo}</strong>. A
          etapa não muda e nenhum e-mail é enviado. Deixe em branco para remover
          a observação.
        </p>

        <Textarea
          aria-label="Nova observação"
          rows={3}
          maxLength={500}
          value={correcao}
          onChange={(event) => setCorrecao(event.target.value)}
          fullWidth
        />

        {error?.action === "correcao" && (
          <p className="admin-order-erro" role="alert">
            {error.mensagem}
          </p>
        )}

        <div className="admin-order-modal-acoes">
          <Button
            variant="outlined"
            onClick={() => setCorrigindo(false)}
            disabled={pending === "correcao"}
          >
            Cancelar
          </Button>
          <Button
            onClick={corrigir}
            loading={pending === "correcao"}
            disabled={pending === "correcao"}
          >
            Salvar correção
          </Button>
        </div>
      </Modal>
    </div>
  );
}
