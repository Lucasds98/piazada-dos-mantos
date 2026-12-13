import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma, TrackingEvent, Usuario } from '@prisma/client';

import { MailService } from '../../mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterTrackingEventDto } from '../dto/register-tracking-event.dto';
import {
  currentTrackingEvent,
  trackingClosedReason,
  trackingIndex,
  trackingInfo,
} from '../order-tracking';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';

@Injectable()
export class RegisterTrackingEventService {
  private readonly logger = new Logger(RegisterTrackingEventService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Registra a próxima etapa do acompanhamento. A timeline só avança (pode
   * pular etapas); nunca repete, volta ou passa de ENTREGUE. O e-mail ao
   * cliente sai depois do commit e não interfere no resultado.
   */
  async execute(
    admin: Pick<Usuario, 'email'>,
    orderId: number,
    data: RegisterTrackingEventDto,
  ) {
    const order = await this.prisma.$transaction(async (tx) => {
      // Serializa atualizações simultâneas do mesmo pedido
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
          acompanhamento: true,
        },
      });

      this.ensureCanAdvance(
        current.status,
        current.acompanhamento,
        data.evento,
      );

      await tx.orderTrackingEvent.create({
        data: {
          orderId,
          evento: data.evento,
          observacao: data.observacao ?? null,
          registradoPor: admin.email,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: {
          id: orderId,
        },
        include: ORDER_INCLUDE,
      });
    });

    // Fora da transação e sem await: falha de e-mail não desfaz o evento
    this.notifyCustomer(order, data.evento, data.observacao ?? null);

    return OrderMapper.toResponse(order, { withCliente: true });
  }

  private ensureCanAdvance(
    status: OrderStatus,
    events: {
      evento: TrackingEvent;
      observacao: string | null;
      createdAt: Date;
    }[],
    evento: TrackingEvent,
  ) {
    // Cancelado/reembolsado ou já entregue (mesma regra das ações do ADMIN)
    const fechado = trackingClosedReason(status, events);

    if (fechado) throw new ConflictException(fechado);

    const atual = currentTrackingEvent(events);

    if (atual && trackingIndex(evento) <= trackingIndex(atual.evento)) {
      throw new ConflictException(
        `A etapa "${trackingInfo(evento).rotulo}" não pode ser registrada: ` +
          `o acompanhamento já está em "${trackingInfo(atual.evento).rotulo}". ` +
          'A timeline só avança.',
      );
    }
  }

  private notifyCustomer(
    order: Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>,
    evento: TrackingEvent,
    observacao: string | null,
  ) {
    const { rotulo, frase } = trackingInfo(evento);

    this.mailService
      .sendOrderTrackingEmail({
        email: order.usuario.email,
        nome: order.usuario.nome,
        orderId: order.id,
        codigoPedido: order.codigo,
        codigoAcompanhamento: order.codigoAcompanhamento,
        rotulo,
        frase,
        observacao,
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Falha ao enviar o e-mail de acompanhamento do pedido ${order.codigo}: ` +
            (error instanceof Error ? error.message : String(error)),
        );
      });
  }
}
