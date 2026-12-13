import { Button, Modal } from "../Ui";

import "./entity.css";

export default function EntityDeleteModal({
  open,
  item,
  title = "Excluir Registro",
  message,
  loading = false,
  onClose,
  onConfirm,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} width={450}>
      <p style={{ marginBottom: 24 }}>{message}</p>

      <div className="entity-modal-actions">
        <Button variant="outlined" color="secondary" onClick={onClose}>
          Cancelar
        </Button>

        <Button
          color="danger"
          loading={loading}
          onClick={() => onConfirm(item)}
        >
          Excluir
        </Button>
      </div>
    </Modal>
  );
}
