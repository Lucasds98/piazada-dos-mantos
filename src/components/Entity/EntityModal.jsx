import { Button, Modal } from "../Ui";

import "./entity.css";

export default function EntityModal({
  open,
  title,
  width = 600,
  loading = false,
  onClose,
  onSubmit,
  children,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} width={width}>
      <form onSubmit={onSubmit}>
        {children}

        <div className="entity-modal-actions">
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            onClick={onClose}
          >
            Cancelar
          </Button>

          <Button type="submit" loading={loading}>
            Salvar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
