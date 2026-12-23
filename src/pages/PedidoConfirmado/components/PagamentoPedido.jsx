import {
  CircleAlert,
  CircleCheck,
  Clock,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";

import { Button } from "../../../components/Ui";

import {
  ONLINE_PAYMENT_METHODS,
  PAYMENT_DEADLINE_HINTS,
  formatOrderDateTime,
  isPaymentDeadlinePast,
} from "../../../utils/order";

const PAGAVEL = ["PENDING", "WAITING_PAYMENT"];
const NAO_CONFIRMADO = ["NAO_CONFIRMADO", "VALOR_DIVERGENTE"];

/** Pedido ainda pode ser pago online pelo cliente (dentro do prazo). */
export function podePagarOnline(order) {
  return Boolean(
    order?.pagamento &&
    order.pagamento.status === "PENDING" &&
    PAGAVEL.includes(order.status) &&
    !isPaymentDeadlinePast(order) &&
    ONLINE_PAYMENT_METHODS.some(
      (method) => method.value === order.pagamento.metodo
    )
  );
}

/**
 * Estado do pagamento exibido ao cliente. Só o status devolvido pelo backend
 * (confirmado pela InfinitePay) mostra "Pagamento confirmado": o retorno do
 * checkout ou o comprovante nunca são tratados como confirmação.
 */
function estadoDoPagamento(order, { verificando, resultado, erro }) {
  const pago = order.pagamento?.status === "PAID";

  // Estorno já feito: vale sobre qualquer status do pagamento
  if (order.status === "REFUNDED") return "estornado";
  if (pago && order.status === "CANCELED") return "pago-cancelado";
  if (pago) return "confirmado";
  if (order.status === "CANCELED") {
    if (order.motivoCancelamento === "EXPIRACAO") return "expirado";
    if (order.motivoCancelamento === "CLIENTE") return "cancelado-cliente";
    return "cancelado";
  }
  if (verificando) return "confirmando";
  if (erro?.tipo === "verificacao") return "sem-resposta";
  if (NAO_CONFIRMADO.includes(resultado)) return "nao-aprovado";
  // Prazo passou e o backend ainda não expirou (carência para webhooks)
  if (PAGAVEL.includes(order.status) && isPaymentDeadlinePast(order)) {
    return "prazo-encerrado";
  }

  return "aguardando";
}

// Prazo exibido enquanto o pedido aguarda pagamento
const COM_PRAZO = ["aguardando", "nao-aprovado", "sem-resposta"];

const CONTEUDO = {
  confirmado: {
    icone: CircleCheck,
    titulo: "Pagamento confirmado",
    texto:
      "A InfinitePay confirmou o seu pagamento. Agora o pedido segue para a preparação.",
  },
  "pago-cancelado": {
    icone: CircleAlert,
    titulo: "Pagamento recebido em pedido cancelado",
    texto:
      "Este pedido foi cancelado depois do pagamento. Nossa equipe vai entrar em contato para o estorno.",
  },
  estornado: {
    icone: RotateCcw,
    titulo: "Pagamento estornado",
    texto:
      "O valor pago neste pedido foi estornado. Em caso de dúvida, fale com a loja.",
  },
  cancelado: {
    icone: CircleAlert,
    titulo: "Pedido cancelado",
    texto: "Este pedido foi cancelado e não pode mais ser pago.",
  },
  "cancelado-cliente": {
    icone: CircleAlert,
    titulo: "Pedido cancelado",
    texto:
      "Você cancelou este pedido e os itens voltaram ao estoque. Ele não pode mais ser pago.",
  },
  expirado: {
    icone: Clock,
    titulo: "Pedido expirado",
    texto:
      "O prazo de pagamento terminou sem pagamento confirmado e os itens voltaram ao estoque. Para comprar, faça um novo pedido.",
  },
  "prazo-encerrado": {
    icone: Clock,
    titulo: "Prazo de pagamento encerrado",
    texto:
      "Se você já pagou, a confirmação chega automaticamente em instantes. Sem pagamento, o pedido será cancelado e os itens voltam ao estoque.",
  },
  confirmando: {
    icone: LoaderCircle,
    titulo: "Confirmando o pagamento…",
    texto: "Estamos conferindo o seu pagamento com a InfinitePay.",
  },
  "sem-resposta": {
    icone: Clock,
    titulo: "Pagamento em confirmação",
    texto:
      "Ainda não conseguimos confirmar o pagamento. Se você concluiu o pagamento, a confirmação chega automaticamente em instantes.",
  },
  "nao-aprovado": {
    icone: CircleAlert,
    titulo: "Pagamento não aprovado",
    texto:
      "A InfinitePay não confirmou este pagamento. Se você ainda não pagou, tente novamente. Se já pagou, aguarde alguns instantes e atualize.",
  },
  aguardando: {
    icone: Clock,
    titulo: "Aguardando pagamento",
    texto:
      "Pague com Pix ou cartão de crédito no ambiente seguro da InfinitePay. O pedido só é considerado pago após a confirmação.",
  },
};

export default function PagamentoPedido({
  order,
  abrindo,
  verificando,
  resultado,
  erro,
  onPagar,
  onAtualizar,
}) {
  const estado = estadoDoPagamento(order, { verificando, resultado, erro });
  const { icone: Icone, titulo, texto } = CONTEUDO[estado];
  const pagavel = podePagarOnline(order) && !verificando;
  const formaOffline = order.pagamento && !podePagarOnline(order);

  return (
    <div
      className={`pedido-pagamento pedido-pagamento--${estado}`}
      role="status"
      data-testid="pedido-pagamento-estado"
      data-estado={estado}
    >
      <div className="pedido-pagamento-cabecalho">
        <Icone size={20} aria-hidden="true" />
        <strong>{titulo}</strong>
      </div>

      <p>
        {estado === "aguardando" && formaOffline
          ? "Pagamento pendente. Esta forma de pagamento não está disponível online."
          : texto}
      </p>

      {COM_PRAZO.includes(estado) && order.expiraEm && (
        <p
          className="pedido-pagamento-prazo"
          data-testid="pedido-pagamento-prazo"
        >
          <strong>Pague até {formatOrderDateTime(order.expiraEm)}.</strong>{" "}
          {PAYMENT_DEADLINE_HINTS[order.pagamento?.metodo]
            ? `${PAYMENT_DEADLINE_HINTS[order.pagamento.metodo]} a partir do pedido; depois disso ele é cancelado e os itens voltam ao estoque.`
            : "Depois disso o pedido é cancelado e os itens voltam ao estoque."}
        </p>
      )}

      {erro?.tipo === "checkout" && (
        <p className="pedido-pagamento-erro" role="alert">
          {erro.mensagem}
        </p>
      )}

      {(pagavel || estado === "sem-resposta" || estado === "nao-aprovado") && (
        <div className="pedido-pagamento-acoes">
          {pagavel && (
            <Button onClick={onPagar} loading={abrindo} disabled={abrindo}>
              {estado === "nao-aprovado"
                ? "Tentar pagar novamente"
                : "Pagar agora"}
            </Button>
          )}

          {(estado === "sem-resposta" || estado === "nao-aprovado") && (
            <Button variant="outlined" onClick={onAtualizar} disabled={abrindo}>
              Atualizar status
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
