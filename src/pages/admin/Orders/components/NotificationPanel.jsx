import { useState } from "react";
import toast from "react-hot-toast";

import { Badge, Button, Card, Modal } from "../../../../components/Ui";
import useOrderNotification from "../../../../hooks/useOrderNotification";
import { formatOrderDate } from "../../../../utils/order";

const STATUS = {
  PENDENTE: { label: "Aguardando envio", color: "warning" },
  ENVIANDO: { label: "Enviando", color: "warning" },
  ENVIADO: { label: "Enviado", color: "success" },
  FALHA: { label: "Falhou", color: "danger" },
  INCERTO: { label: "Incerto", color: "danger" },
};

const ORIENTACAO = {
  FALHA:
    "O sistema parou de tentar. Corrija a causa, se necessário, e reenvie o aviso.",
  INCERTO:
    "Confira na caixa de entrada e no spam se o e-mail chegou antes de reenviar. O sistema não repete sozinho.",
};

const AVISO_REPETIDO = {
  ENVIADO: "Este aviso já foi enviado: você receberá o e-mail repetido. ",
  INCERTO:
    "O envio anterior pode ter chegado: neste caso você receberá o e-mail repetido. ",
};

const RESULTADO = {
  AGUARDANDO: "Aguardando envio",
  EM_ANDAMENTO: "Enviando",
  ENVIADO: "Enviado",
  FALHA_TEMPORARIA: "Falha temporária",
  FALHA_DEFINITIVA: "Falha definitiva",
  INCERTO: "Resultado incerto",
};

const dataHora = (value) => formatOrderDate(value, { withTime: true });

/** Admin: aviso de encomenda paga por e-mail, histórico e reenvio. */
export default function NotificationPanel({ orderId }) {
  const { data, loading, resending, error, loadNotification, resend } =
    useOrderNotification(orderId);
  const [confirmando, setConfirmando] = useState(false);
  const aviso = data?.aviso;
  const status = STATUS[aviso?.status] ?? {
    label: aviso?.status,
    color: "secondary",
  };

  async function reenviar() {
    const ok = await resend();

    setConfirmando(false);
    if (ok) toast.success("Reenvio registrado. Sai em até 1 minuto.");
  }

  return (
    <Card className="admin-order-card">
      <Card.Content>
        <div className="admin-order-card-topo">
          <h2 className="admin-order-card-titulo">Aviso de encomenda</h2>
          <Button
            variant="text"
            size="sm"
            onClick={loadNotification}
            disabled={loading || resending}
          >
            Atualizar
          </Button>
        </div>

        {data && !data.ativo && (
          <p className="admin-order-nota">
            Os avisos por e-mail estão desativados.
          </p>
        )}
        {data?.ativo && !data.configurado && (
          <p className="admin-order-nota">
            A configuração de e-mail está incompleta no servidor: nenhum aviso
            sai até ela ser concluída.
          </p>
        )}

        {loading && !data && <p className="admin-order-nota">Carregando…</p>}

        {data && !aviso && (
          <p className="admin-order-nota">
            Nenhum aviso foi gerado para este pedido.
          </p>
        )}

        {aviso && (
          <>
            <div className="admin-order-status-atual">
              <span>
                E-mail{data.destinatario ? ` para ${data.destinatario}` : ""}
              </span>
              <Badge color={status.color} variant="outlined">
                {status.label}
              </Badge>
            </div>

            {aviso.erro && (
              <p className="admin-order-nota">
                <strong>{aviso.erro}</strong>
                {aviso.status === "PENDENTE" && aviso.proximaTentativaEm
                  ? ` Nova tentativa a partir de ${dataHora(aviso.proximaTentativaEm)}.`
                  : ""}
              </p>
            )}
            {ORIENTACAO[aviso.status] && (
              <p className="admin-order-nota">{ORIENTACAO[aviso.status]}</p>
            )}

            {aviso.tentativas.length > 0 && (
              <ol
                className="admin-order-historico"
                aria-label="Histórico de envios"
              >
                {aviso.tentativas.map((tentativa) => (
                  <li key={tentativa.id}>
                    <div>
                      <strong>
                        {RESULTADO[tentativa.resultado] ?? tentativa.resultado}
                      </strong>
                      <time dateTime={tentativa.createdAt}>
                        {dataHora(tentativa.createdAt)}
                      </time>
                    </div>
                    {tentativa.erro && (
                      <p>
                        {tentativa.erro}
                        {tentativa.erroCodigo
                          ? ` (${tentativa.erroCodigo})`
                          : ""}
                      </p>
                    )}
                    <p className="admin-order-historico-usuario">
                      {tentativa.origem === "MANUAL"
                        ? `Reenvio pedido por: ${tentativa.usuario ?? "—"}`
                        : "Automático"}
                    </p>
                  </li>
                ))}
              </ol>
            )}

            {aviso.podeReenviar && (
              <div className="admin-order-modal-acoes">
                <Button
                  variant="outlined"
                  onClick={() => setConfirmando(true)}
                  disabled={resending}
                >
                  Reenviar aviso
                </Button>
              </div>
            )}
          </>
        )}

        {error && (
          <p className="admin-order-erro" role="alert">
            {error}
          </p>
        )}
      </Card.Content>

      <Modal
        open={confirmando}
        onClose={() => !resending && setConfirmando(false)}
        title="Reenviar aviso"
        width={460}
      >
        <p className="admin-order-modal-texto">
          Reenviar o aviso desta encomenda por e-mail?
        </p>
        <p className="admin-order-nota">
          {AVISO_REPETIDO[aviso?.status] ?? ""}O reenvio fica registrado com o
          seu e-mail.
        </p>

        <div className="admin-order-modal-acoes">
          <Button
            variant="outlined"
            onClick={() => setConfirmando(false)}
            disabled={resending}
          >
            Cancelar
          </Button>
          <Button onClick={reenviar} loading={resending} disabled={resending}>
            Reenviar
          </Button>
        </div>
      </Modal>
    </Card>
  );
}
