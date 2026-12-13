import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, PaymentStatus, Prisma, Usuario } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdateOrderStatusDto } from '../dto/update-order-status.dto';
import {
  ORDER_STATUS_LABELS,
  allowedStatusTransitions,
  canChangeStatus,
} from '../order-status.rules';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';

@Injectable()
export class UpdateOrderStatusService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Altera o status interno seguindo a máquina de estados do backend.
   * Ao chegar em PAID, o pagamento também é marcado como pago. Tudo
   * (pedido, pagamento e histórico) acontece em uma transação. Não envia
   * e-mail e não mexe no acompanhamento Piazada.
   */
  async execute(
    admin: Pick<Usuario, 'email'>,
    orderId: number,
    data: UpdateOrderStatusDto,
  ) {
    const order = await this.prisma.$transaction(async (tx) => {
      // Serializa alterações simultâneas do mesmo pedido
      const locked = await tx.$queryRaw<{ id: number }[]>(
        Prisma.sql`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`,
      );

      if (!locked.length) {
        throw new NotFoundException('Pedido não encontrado.');
      }

      const current = await tx.order.findUniqueOrThrow({
        where: {
          id: orderId,
        },
        select: {
          status: true,
          pagamento: {
            select: {
              id: true,
            },
          },
        },
      });

      this.ensureTransition(current.status, data.status);

      await tx.order.update({
        where: {
          id: orderId,
        },
        data: {
          status: data.status,
        },
      });

      if (data.status === OrderStatus.PAID) {
        if (!current.pagamento) {
          throw new ConflictException(
            'Pedido sem pagamento registrado: não é possível marcá-lo como pago.',
          );
        }

        await tx.payment.update({
          where: {
            id: current.pagamento.id,
          },
          data: {
            status: PaymentStatus.PAID,
            pagoEm: new Date(),
          },
        });
      }

      await this.recordHistory(tx, {
        orderId,
        from: current.status,
        to: data.status,
        observacao: data.observacao ?? null,
        admin: admin.email,
      });

      return tx.order.findUniqueOrThrow({
        where: {
          id: orderId,
        },
        include: ORDER_INCLUDE,
      });
    });

    return OrderMapper.toResponse(order, { withCliente: true });
  }

  private ensureTransition(from: OrderStatus, to: OrderStatus) {
    if (canChangeStatus(from, to)) return;

    const proximos = allowedStatusTransitions(from).map(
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

  /** Histórico interno (quem alterou e por quê). */
  private recordHistory(
    tx: Prisma.TransactionClient,
    params: {
      orderId: number;
      from: OrderStatus;
      to: OrderStatus;
      observacao: string | null;
      admin: string;
    },
  ) {
    const descricao =
      `Status alterado de "${ORDER_STATUS_LABELS[params.from]}" ` +
      `para "${ORDER_STATUS_LABELS[params.to]}".` +
      (params.observacao ? ` ${params.observacao}` : '');

    return tx.orderHistory.create({
      data: {
        orderId: params.orderId,
        status: params.to,
        descricao,
        usuario: params.admin,
      },
    });
  }
}
