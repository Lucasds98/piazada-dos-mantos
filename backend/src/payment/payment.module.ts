import { Logger, Module } from '@nestjs/common';

import { OrderCancellationService } from '../order/services/order-cancellation.service';
import { OrderNotificationModule } from '../order-notification/order-notification.module';
import { PrismaService } from '../prisma/prisma.service';

import { InfinitePayClient } from './infinitepay/infinitepay.client';
import {
  INFINITEPAY_CONFIG,
  loadInfinitePayConfig,
  missingInfinitePayConfig,
} from './infinitepay/infinitepay.config';
import { InfinitePayWebhookController } from './infinitepay-webhook.controller';
import { OrderExpirationScheduler } from './order-expiration.scheduler';
import { PaymentController } from './payment.controller';
import { ConfirmPaymentService } from './services/confirm-payment.service';
import { CreateCheckoutService } from './services/create-checkout.service';
import { ExpireOrdersService } from './services/expire-orders.service';
import { VerifyOrderPaymentService } from './services/verify-order-payment.service';

@Module({
  // Aviso ao ADMIN de encomenda paga
  imports: [OrderNotificationModule],
  controllers: [PaymentController, InfinitePayWebhookController],
  providers: [
    PrismaService,
    {
      // Lida uma vez; sem ela o pagamento online responde 503 e o resto
      // da aplicação segue normal. Só os NOMES das variáveis são logados.
      provide: INFINITEPAY_CONFIG,
      useFactory: () => {
        const missing = missingInfinitePayConfig();

        if (missing.length > 0) {
          new Logger('PaymentModule').warn(
            `Pagamento online (InfinitePay) desativado: configure ${missing.join(', ')}.`,
          );
        } else if (!process.env.INFINITEPAY_API_KEY?.trim()) {
          new Logger('PaymentModule').warn(
            'Links de pagamento desativados: configure INFINITEPAY_API_KEY (valid_until exige a chave). Webhook e verificação seguem ativos.',
          );
        }

        return loadInfinitePayConfig();
      },
    },
    InfinitePayClient,
    CreateCheckoutService,
    ConfirmPaymentService,
    VerifyOrderPaymentService,
    // Cancelamento seguro (o mesmo do admin e do cliente) e expiração
    OrderCancellationService,
    ExpireOrdersService,
    OrderExpirationScheduler,
  ],
  // Pedidos: expiração sob demanda na compra e no cancelamento do cliente
  exports: [ExpireOrdersService],
})
export class PaymentModule {}
