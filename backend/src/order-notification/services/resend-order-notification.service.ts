import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  OrderNotificationAttemptResult,
  OrderNotificationOrigin,
  OrderNotificationStatus,
  Usuario,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  ORDER_NOTIFICATION_CONFIG,
  type OrderNotificationConfig,
} from '../order-notification.config';
import { REENVIAVEIS } from '../order-notification.rules';
import { FindOrderNotificationService } from './find-order-notification.service';

/**
 * ADMIN: reenvio manual de aviso já concluído (enviado, falha ou incerto).
 * Quem pediu e quando fica registrado na hora; o agendador faz o envio (até
 * 1 minuto).
 */
@Injectable()
export class ResendOrderNotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly find: FindOrderNotificationService,
    @Inject(ORDER_NOTIFICATION_CONFIG)
    private readonly config: OrderNotificationConfig,
  ) {}

  async execute(admin: Pick<Usuario, 'email'>, orderId: number) {
    if (!this.config.ativo || !this.config.email) {
      throw new ServiceUnavailableException(
        'O aviso por e-mail está desativado ou incompleto no servidor.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const aviso = await tx.orderNotification.findUnique({
        where: { orderId },
        select: { id: true },
      });

      if (!aviso) throw new NotFoundException('Aviso não encontrado.');

      // Condicional: dois cliques (ou dois administradores) geram um só
      const { count } = await tx.orderNotification.updateMany({
        where: { id: aviso.id, status: { in: REENVIAVEIS } },
        data: {
          status: OrderNotificationStatus.PENDENTE,
          tentativas: 0,
          proximaTentativaEm: new Date(),
          erroCodigo: null,
          erro: null,
        },
      });

      if (!count) {
        throw new ConflictException('Já existe um envio em andamento.');
      }

      await tx.orderNotificationAttempt.create({
        data: {
          notificationId: aviso.id,
          origem: OrderNotificationOrigin.MANUAL,
          usuario: admin.email,
          resultado: OrderNotificationAttemptResult.AGUARDANDO,
        },
      });
    });

    return this.find.execute(orderId);
  }
}
