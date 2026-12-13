import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CorrectTrackingEventDto } from '../dto/correct-tracking-event.dto';
import { currentTrackingEvent } from '../order-tracking';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';

@Injectable()
export class CorrectTrackingEventService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Corrige SOMENTE a observação do último evento registrado. A etapa em si
   * não muda e eventos anteriores não podem ser alterados. Não envia e-mail
   * (não é uma nova atualização).
   */
  async execute(orderId: number, data: CorrectTrackingEventDto) {
    const order = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: number }[]>(
        Prisma.sql`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`,
      );

      if (!locked.length) {
        throw new NotFoundException('Pedido não encontrado.');
      }

      const events = await tx.orderTrackingEvent.findMany({
        where: {
          orderId,
        },
      });

      const ultimo = currentTrackingEvent(events);

      if (!ultimo) {
        throw new ConflictException(
          'Este pedido ainda não tem etapas de acompanhamento.',
        );
      }

      await tx.orderTrackingEvent.update({
        where: {
          id: ultimo.id,
        },
        data: {
          observacao: data.observacao,
        },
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
}
