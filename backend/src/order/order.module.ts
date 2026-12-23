import { Module } from '@nestjs/common';

import { AddressModule } from '../address/address.module';
import { CartModule } from '../cart/cart.module';
import { MailModule } from '../mail/mail.module';
import { PaymentModule } from '../payment/payment.module';
import { PrismaService } from '../prisma/prisma.service';
import { ShippingModule } from '../shipping/shipping.module';

import { OrderController } from './order.controller';
import { CancelOrderService } from './services/cancel-order.service';
import { CorrectTrackingEventService } from './services/correct-tracking-event.service';
import { CreateOrderService } from './services/create-order.service';
import { FindOrderService } from './services/find-order.service';
import { OrderCancellationService } from './services/order-cancellation.service';
import { OrderCodeService } from './services/order-code.service';
import { RegisterTrackingEventService } from './services/register-tracking-event.service';
import { UpdateCarrierTrackingService } from './services/update-carrier-tracking.service';
import { UpdateOrderStatusService } from './services/update-order-status.service';

@Module({
  // Carrinho (regras/preço), endereço (findOwned) e frete (cálculo único)
  // Mail: aviso ao cliente a cada nova etapa do acompanhamento
  // Payment: expiração sob demanda (ExpireOrdersService)
  imports: [
    CartModule,
    AddressModule,
    ShippingModule,
    MailModule,
    PaymentModule,
  ],
  controllers: [OrderController],
  providers: [
    PrismaService,
    CreateOrderService,
    FindOrderService,
    OrderCodeService,
    RegisterTrackingEventService,
    CorrectTrackingEventService,
    UpdateOrderStatusService,
    UpdateCarrierTrackingService,
    OrderCancellationService,
    CancelOrderService,
  ],
})
export class OrderModule {}
