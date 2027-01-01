import { Logger, Module } from '@nestjs/common';

import { PreorderMailClient } from './email/preorder-mail.client';
import {
  ORDER_NOTIFICATION_CONFIG,
  loadOrderNotificationConfig,
  missingOrderNotificationConfig,
} from './order-notification.config';
import { OrderNotificationController } from './order-notification.controller';
import { OrderNotificationScheduler } from './order-notification.scheduler';
import { FindOrderNotificationService } from './services/find-order-notification.service';
import { RegisterOrderNotificationService } from './services/register-order-notification.service';
import { ResendOrderNotificationService } from './services/resend-order-notification.service';
import { SendOrderNotificationsService } from './services/send-order-notifications.service';

/** Aviso de encomenda paga por e-mail ao ADMIN (desligado por padrão). */
@Module({
  controllers: [OrderNotificationController],
  providers: [
    {
      provide: ORDER_NOTIFICATION_CONFIG,
      useFactory: () => {
        const config = loadOrderNotificationConfig();
        const missing = missingOrderNotificationConfig();

        // Só os NOMES das variáveis
        if (config.ativo && missing.length > 0) {
          new Logger('OrderNotificationModule').warn(
            `Avisos de encomenda com configuração incompleta: ${missing.join(', ')}.`,
          );
        }

        return config;
      },
    },
    PreorderMailClient,
    RegisterOrderNotificationService,
    SendOrderNotificationsService,
    FindOrderNotificationService,
    ResendOrderNotificationService,
    OrderNotificationScheduler,
  ],
  // Pagamento: registra o aviso na transação da confirmação
  exports: [RegisterOrderNotificationService],
})
export class OrderNotificationModule {}
