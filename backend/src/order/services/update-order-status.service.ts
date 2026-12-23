import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  Prisma,
  Usuario,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { isTransactionConflict } from '../../prisma/transaction-conflict';
import { UpdateOrderStatusDto } from '../dto/update-order-status.dto';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_CONFIRMATION_ONLY_STATUSES,
  allowedAdminStatusTransitions,
  canAdminChangeStatus,
} from '../order-status.rules';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';
import { OrderCancellationService } from './order-cancellation.service';

type HistoryParams = {
  orderId: number;
  from: OrderStatus;
  to: OrderStatus;
  observacao: string | null;
  admin: string;
};

export const CONCORRENCIA_STATUS =
  'Outra operação alterou este pedido ou o estoque dele ao mesmo tempo. Nada foi alterado: tente novamente.';

@Injectable()
export class UpdateOrderStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cancellation: OrderCancellationService,
  ) {}

  /**
   * Altera o status interno seguindo a máquina de estados do backend, na
   * visão do ADMIN: "Pago" nunca é definido aqui (só pela confirmação do
   * pagamento, integração futura). Cancelamento (só antes do pagamento)
   * exige motivo e devolve ao estoque exatamente o que a venda baixou
   * (OrderCancellationService, o mesmo do cliente e da expiração).
   * Pedido, estoque e histórico mudam em uma transação. O pagamento não é
   * alterado. Não envia e-mail e não mexe no acompanhamento Piazada.
   */
  async execute(
    admin: Pick<Usuario, 'email'>,
    orderId: number,
    data: UpdateOrderStatusDto,
  ) {
    if (PAYMENT_CONFIRMATION_ONLY_STATUSES.includes(data.status)) {
      throw new ConflictException(
        `O status "${ORDER_STATUS_LABELS[data.status]}" é definido somente pela confirmação do pagamento.`,
      );
    }

    const observacao = data.observacao ?? null;

    if (data.status === OrderStatus.CANCELED && !observacao) {
      throw new BadRequestException('Informe o motivo do cancelamento.');
    }

    const order = await this.runTransaction(async (tx) => {
      // Serializa alterações simultâneas do mesmo pedido
      const locked = await this.cancellation.lockOrder(tx, orderId);

      if (!locked) {
        throw new NotFoundException('Pedido não encontrado.');
      }

      const current = await tx.order.findUniqueOrThrow({
        where: {
          id: orderId,
        },
        select: {
          status: true,
          codigo: true,
        },
      });

      this.ensureTransition(current.status, data.status);

      const historico = {
        orderId,
        from: current.status,
        to: data.status,
        observacao,
        admin: admin.email,
      };

      if (data.status === OrderStatus.CANCELED) {
        await this.cancellation.cancel(tx, {
          orderId,
          codigo: current.codigo,
          motivo: CancellationReason.MANUAL,
          autor: admin.email,
          descricao: this.historyText(historico),
          observacaoEstoque: `Cancelamento — pedido ${current.codigo}.`,
        });
      } else {
        await tx.order.update({
          where: {
            id: orderId,
          },
          data: {
            status: data.status,
          },
        });

        await this.recordHistory(tx, historico);
      }

      return tx.order.findUniqueOrThrow({
        where: {
          id: orderId,
        },
        include: ORDER_INCLUDE,
      });
    });

    return OrderMapper.toResponse(order, { withCliente: true });
  }

  /**
   * Deadlock/serialização abortados pelo PostgreSQL: nada foi gravado. Ação
   * do ADMIN: responde 409 (ele repete) em vez de 500, sem repetir sozinho.
   */
  private async runTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(fn);
    } catch (error) {
      if (isTransactionConflict(error)) {
        throw new ConflictException(CONCORRENCIA_STATUS);
      }

      throw error;
    }
  }

  private ensureTransition(from: OrderStatus, to: OrderStatus) {
    if (canAdminChangeStatus(from, to)) return;

    const proximos = allowedAdminStatusTransitions(from).map(
      (status) => ORDER_STATUS_LABELS[status],
    );

    throw new ConflictException(
      `Não é possível alterar o status de "${ORDER_STATUS_LABELS[from]}" ` +
        `para "${ORDER_STATUS_LABELS[to]}". ` +
        (proximos.length
          ? `Próximos status possíveis: ${proximos.join(', ')}.`
          : 'Este pedido não tem próximos status.'),
    );
  }

  private historyText(params: HistoryParams) {
    return (
      `Status alterado de "${ORDER_STATUS_LABELS[params.from]}" ` +
      `para "${ORDER_STATUS_LABELS[params.to]}".` +
      (params.observacao ? ` ${params.observacao}` : '')
    );
  }

  /** Histórico interno (quem alterou e por quê). */
  private recordHistory(tx: Prisma.TransactionClient, params: HistoryParams) {
    return tx.orderHistory.create({
      data: {
        orderId: params.orderId,
        status: params.to,
        descricao: this.historyText(params),
        usuario: params.admin,
      },
    });
  }
}
