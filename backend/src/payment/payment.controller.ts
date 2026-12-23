import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { CreateCheckoutService } from './services/create-checkout.service';
import { VerifyOrderPaymentService } from './services/verify-order-payment.service';

type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/**
 * Pagamento do pedido pelo próprio cliente (dono vem do token; pedido de
 * outro usuário → 404). Nada aqui marca o pedido como pago sem o
 * payment_check da InfinitePay.
 */
@UseGuards(JwtAuthGuard)
@Controller('orders/:id/pagamento')
export class PaymentController {
  constructor(
    private readonly createCheckoutService: CreateCheckoutService,
    private readonly verifyOrderPaymentService: VerifyOrderPaymentService,
  ) {}

  /** URL do checkout hospedado (gera uma vez; depois reaproveita). */
  @Post('checkout')
  @HttpCode(200)
  checkout(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.createCheckoutService.execute(req.user, id);
  }

  /** Retorno do checkout: consulta o payment_check no servidor. */
  @Post('verificar')
  @HttpCode(200)
  verify(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: VerifyPaymentDto,
  ) {
    return this.verifyOrderPaymentService.execute(req.user, id, data);
  }
}
