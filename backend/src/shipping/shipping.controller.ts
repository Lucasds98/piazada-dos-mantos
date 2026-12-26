import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { QuoteShippingDto } from './dto/quote-shipping.dto';
import { QuoteShippingService } from './services/quote-shipping.service';

// request.user é o usuário carregado do banco pelo JwtStrategy
type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/** Frete: cotação a partir do carrinho do usuário autenticado. */
@UseGuards(JwtAuthGuard)
@Controller('shipping')
export class ShippingController {
  constructor(private readonly quoteShippingService: QuoteShippingService) {}

  // Consulta sem efeito colateral: 200 (não cria recurso)
  @Post('quote')
  @HttpCode(200)
  quote(@Req() req: AuthenticatedRequest, @Body() data: QuoteShippingDto) {
    return this.quoteShippingService.execute(
      req.user.id,
      data.cep,
      data.enderecoId,
    );
  }
}
