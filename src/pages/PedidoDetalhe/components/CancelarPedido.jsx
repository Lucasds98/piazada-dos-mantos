import { useState } from "react";
import toast from "react-hot-toast";

import { Button, Modal } from "../../../components/Ui";

import useCancelOrder from "../../../hooks/useCancelOrder";

import "./CancelarPedido.css";

/**
 * Cancelamento do pedido pelo próprio cliente. Só aparece quando o backend
 * permite (`podeCancelar`: aguardando pagamento) e sempre pede confirmação.
 * O backend confere tudo de novo: se o pagamento foi confirmado nesse meio
 * tempo, responde 409 e a tela recarrega o pedido.
 */
export default function CancelarPedido({ order, setOrder, onAtualizar }) {
  const [aberto, setAberto] = useState(false);
  const { cancelar, cancelando, erro, limparErro } = useCancelOrder(
    order.id,
    setOrder
  );

  if (!order.podeCancelar) return null;

  const fechar = () => {
    if (cancelando) return;

    setAberto(false);
    limparErro();
  };

  const confirmar = async () => {
    const resultado = await cancelar();

    if (resultado.ok) {
      setAberto(false);
      toast.success("Pedido cancelado.");
      return;
    }

    // Recusa do backend (409: pagamento confirmado, em verificação, já
    // cancelado): o estado do pedido mudou; avisa e mostra o estado real.
    // Erro de rede/servidor: mantém o modal com a mensagem.
    if (resultado.erro.code) {
      setAberto(false);
      limparErro();
      toast.error(resultado.erro.mensagem);
      onAtualizar?.();
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        color="danger"
        size="sm"
        className="cancelar-pedido-botao"
        onClick={() => setAberto(true)}
      >
        Cancelar pedido
      </Button>

      <Modal
        open={aberto}
        onClose={fechar}
        title="Cancelar este pedido?"
        width={460}
        className="cancelar-pedido-modal"
      >
        <p>
          O pedido <strong>{order.codigo}</strong> será cancelado e os itens
          voltam ao estoque. Ele não poderá mais ser pago.
        </p>
        <p className="cancelar-pedido-alerta">
          Já pagou? Não cancele: aguarde alguns minutos pela confirmação do
          pagamento e atualize a página.
        </p>

        {erro && (
          <p className="cancelar-pedido-erro" role="alert">
            {erro.mensagem}
          </p>
        )}

        <div className="cancelar-pedido-acoes">
          <Button variant="outlined" onClick={fechar} disabled={cancelando}>
            Voltar
          </Button>
          <Button
            color="danger"
            onClick={confirmar}
            loading={cancelando}
            disabled={cancelando}
          >
            Sim, cancelar pedido
          </Button>
        </div>
      </Modal>
    </>
  );
}
