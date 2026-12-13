import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { AddCartItemService } from './services/add-cart-item.service';
import { ClearCartService } from './services/clear-cart.service';
import { FindCartService } from './services/find-cart.service';
import { RemoveCartItemService } from './services/remove-cart-item.service';
import { UpdateCartItemService } from './services/update-cart-item.service';

// request.user é o usuário carregado do banco pelo JwtStrategy
type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/**
 * Carrinho do usuário autenticado (CUSTOMER ou ADMIN).
 * O usuário vem sempre do token; nunca do body ou da URL.
 * Todas as operações devolvem o carrinho atualizado.
 */
@UseGuards(JwtAuthGuard)
@Controller('cart')
export class CartController {
  constructor(
    private readonly findCartService: FindCartService,
    private readonly addCartItemService: AddCartItemService,
    private readonly updateCartItemService: UpdateCartItemService,
    private readonly removeCartItemService: RemoveCartItemService,
    private readonly clearCartService: ClearCartService,
  ) {}

  @Get()
  find(@Req() req: AuthenticatedRequest) {
    return this.findCartService.executeWithCurrentPrices(req.user.id);
  }

  @Post('items')
  addItem(@Req() req: AuthenticatedRequest, @Body() data: AddCartItemDto) {
    return this.addCartItemService.execute(req.user.id, data);
  }

  @Patch('items/:id')
  updateItem(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateCartItemDto,
  ) {
    return this.updateCartItemService.execute(req.user.id, id, data);
  }

  @Delete('items/:id')
  removeItem(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.removeCartItemService.execute(req.user.id, id);
  }

  @Delete()
  clear(@Req() req: AuthenticatedRequest) {
    return this.clearCartService.execute(req.user.id);
  }
}
