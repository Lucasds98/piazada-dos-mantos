import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  PaymentStatus,
  Usuario,
} from '@prisma/client';

import {
  ConfirmPaymentService,
  noticeKey,
} from '../../payment/services/confirm-payment.service';
import { ExpireOrdersService } from '../../payment/services/expire-orders.service';
import { PrismaService } from '../../prisma/prisma.service';
import { isTransactionConflict } from '../../prisma/transaction-conflict';
import { formatBrasilia, isOpenOrder } from '../order-payment-deadline';
import { ORDER_STATUS_LABELS } from '../order-status.rules';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';
import { OrderCancellationService } from './order-cancellation.service';

export const PEDIDO_JA_PAGO =
  'O pagamento deste pedido foi confirmado e ele não pode mais ser cancelado por aqui. Fale com a loja.';

export const PAGAMENTO_EM_VERIFICACAO =
  'Recebemos um aviso de pagamento deste pedido e ainda não conseguimos confirmá-lo com a InfinitePay. Aguarde alguns minutos e atualize o pedido antes de cancelar.';

export const CANCELAMENTO_CONCORRENTE =
  'Este pedido foi alterado ao mesmo tempo por outra operação. Atualize o pedido e tente novamente.';

const conflict = (code: string, message: string) =>
  new ConflictException({ statusCode: 409, code, message });

/**
 * Cancelamento do PRÓPRIO pedido pelo cliente (dono vem do token; pedido de
 * outra conta → 404). Só antes do pagamento: PENDING ou WAITING_PAYMENT.
 *
 * Antes de cancelar, avisos de pagamento já recebidos são conferidos na
 * InfinitePay (pago → 409, sem cancelar). Depois, com o pedido travado (o
 * mesmo lock da confirmação, do admin e da expiração), tudo é conferido de
 * novo e o OrderCancellationService devolve o estoque exatamente uma vez.
 *
 * Cancelar NÃO invalida um link já emitido pela InfinitePay (a API não
 * permite): pagamento que chegue depois vira alerta para estorno manual.
 */
@Injectable()
export class CancelOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cancellation: OrderCancellationService,
    private readonly expireOrders: ExpireOrdersService,
  ) {}

  async execute(usuario: Pick<Usuario, 'id' | 'email'>, orderId: number) {
    const owned = await this.prisma.order.findFirst({
      where: { id: orderId, usuarioId: usuario.id },
      select: { id: true },
    });

    if (!owned) throw new NotFoundException('Pedido não encontrado.');

    const pedido = await this.expireOrders.findSnapshot(orderId);

    if (!pedido) throw new NotFoundException('Pedido não encontrado.');

    this.ensureCancelable(pedido.status, pedido.pagamento?.status);

    // Aviso de pagamento recebido: confere na InfinitePay antes de cancelar
    const avisos = await this.expireOrders.checkPendingNotices(
      pedido.pagamento,
    );

    if (avisos.pago) throw conflict('PEDIDO_JA_PAGO', PEDIDO_JA_PAGO);

    if (avisos.indisponivel) {
      throw conflict('PAGAMENTO_EM_VERIFICACAO', PAGAMENTO_EM_VERIFICACAO);
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        if (!(await this.cancellation.lockOrder(tx, orderId))) {
          throw new NotFoundException('Pedido não encontrado.');
        }

        const atual = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          select: {
            codigo: true,
            status: true,
            usuarioId: true,
            pagamento: { select: { status: true, payload: true } },
          },
        });

        if (atual.usuarioId !== usuario.id) {
          throw new NotFoundException('Pedido não encontrado.');
        }

        // Pagamento confirmado (ou outra mudança) enquanto conferíamos
        this.ensureCancelable(atual.status, atual.pagamento?.status);

        const novos = ConfirmPaymentService.noticesOf(
          atual.pagamento?.payload ?? null,
        ).filter((aviso) => !avisos.verificados.includes(noticeKey(aviso)));

        if (novos.length) {
          throw conflict('PAGAMENTO_EM_VERIFICACAO', PAGAMENTO_EM_VERIFICACAO);
        }

        const em = new Date();

        await this.cancellation.cancel(tx, {
          orderId,
          codigo: atual.codigo,
          motivo: CancellationReason.CLIENTE,
          autor: usuario.email,
          em,
          descricao:
            `Pedido cancelado pelo cliente em ${formatBrasilia(em)} ` +
            '(horário de Brasília), antes do pagamento. Estoque devolvido.',
          observacaoEstoque: `Cancelamento pelo cliente — pedido ${atual.codigo}.`,
        });
      });
    } catch (error) {
      if (isTransactionConflict(error)) {
        throw conflict('CANCELAMENTO_CONCORRENTE', CANCELAMENTO_CONCORRENTE);
      }

      throw error;
    }

    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });

    return OrderMapper.toResponse(order);
  }

  private ensureCancelable(
    status: OrderStatus,
    pagamento: PaymentStatus | undefined,
  ) {
    if (status === OrderStatus.CANCELED) {
      throw conflict('PEDIDO_JA_CANCELADO', 'Este pedido já está cancelado.');
    }

    if (pagamento === PaymentStatus.PAID || !isOpenOrder(status)) {
      const etapa =
        status === OrderStatus.PENDING || status === OrderStatus.WAITING_PAYMENT
          ? ''
          : ` (status atual: ${ORDER_STATUS_LABELS[status]})`;

      throw conflict('PEDIDO_JA_PAGO', `${PEDIDO_JA_PAGO}${etapa}`.trim());
    }
  }
}
