import { useState } from "react";

import { Button, Input, Modal } from "../../../../components/Ui";

// Previsão gravada ao meio-dia UTC → AAAA-MM-DD para o campo de data
const toDateInput = (value) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

/**
 * Rastreio da transportadora (separado da timeline Piazada e do status).
 * Campo vazio remove a informação.
 */
export default function CarrierModal({
  order,
  open,
  pending,
  error,
  onClose,
  onSave,
}) {
  const [form, setForm] = useState(() => ({
    transportadora: order.transportadora ?? "",
    codigoRastreio: order.codigoRastreio ?? "",
    previsaoEntrega: toDateInput(order.previsaoEntrega),
  }));

  const salvando = pending === "rastreio";

  function campo(nome) {
    return {
      value: form[nome],
      onChange: (event) =>
        setForm((atual) => ({ ...atual, [nome]: event.target.value })),
    };
  }

  return (
    <Modal
      open={open}
      onClose={() => !salvando && onClose()}
      title="Rastreio da transportadora"
      width={480}
    >
      <form
        className="admin-order-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({
            transportadora: form.transportadora.trim(),
            codigoRastreio: form.codigoRastreio.trim(),
            previsaoEntrega: form.previsaoEntrega,
          });
        }}
      >
        <Input
          label="Transportadora"
          aria-label="Transportadora"
          maxLength={100}
          placeholder="Ex.: Correios"
          fullWidth
          {...campo("transportadora")}
        />

        <Input
          label="Código de rastreio"
          aria-label="Código de rastreio"
          maxLength={100}
          placeholder="Ex.: AA123456789BR"
          fullWidth
          {...campo("codigoRastreio")}
        />

        <Input
          label="Previsão de entrega"
          aria-label="Previsão de entrega"
          type="date"
          fullWidth
          {...campo("previsaoEntrega")}
        />

        <p className="admin-order-nota">
          Não altera o status nem o acompanhamento Piazada, e não envia e-mail.
          Deixe um campo vazio para removê-lo.
        </p>

        {error?.action === "rastreio" && (
          <p className="admin-order-erro" role="alert">
            {error.mensagem}
          </p>
        )}

        <div className="admin-order-modal-acoes">
          <Button
            type="button"
            variant="outlined"
            onClick={onClose}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button type="submit" loading={salvando} disabled={salvando}>
            Salvar rastreio
          </Button>
        </div>
      </form>
    </Modal>
  );
}
