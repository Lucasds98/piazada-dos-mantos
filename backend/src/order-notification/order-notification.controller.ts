import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { FindOrderNotificationService } from './services/find-order-notification.service';
import { ResendOrderNotificationService } from './services/resend-order-notification.service';

type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/** Aviso de encomenda do pedido (somente ADMIN). */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('orders/:orderId/aviso-encomenda')
export class OrderNotificationController {
  constructor(
    private readonly findService: FindOrderNotificationService,
    private readonly resendService: ResendOrderNotificationService,
  ) {}

  @Get()
  find(@Param('orderId', ParseIntPipe) orderId: number) {
    return this.findService.execute(orderId);
  }

  @Post('reenvio')
  @HttpCode(200)
  resend(
    @Req() req: AuthenticatedRequest,
    @Param('orderId', ParseIntPipe) orderId: number,
  ) {
    return this.resendService.execute(req.user, orderId);
  }
}
