import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { CreateStockMovementDto } from './dto/create-stock-movement.dto';
import {
  FindStockMovementsQuery,
  FindStockQuery,
} from './dto/find-stock.query';
import { FindStockService } from './services/find-stock.service';
import { StockMovementService } from './services/stock-movement.service';

type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/** Admin de estoque (somente ADMIN). */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('stock')
export class StockController {
  constructor(
    private readonly findStockService: FindStockService,
    private readonly stockMovementService: StockMovementService,
  ) {}

  @Get()
  findAll(@Query() query: FindStockQuery) {
    return this.findStockService.findAll(query);
  }

  @Get(':variantSizeId/movimentacoes')
  findMovements(
    @Param('variantSizeId', ParseIntPipe) variantSizeId: number,
    @Query() query: FindStockMovementsQuery,
  ) {
    return this.findStockService.findMovements(variantSizeId, query);
  }

  @Post(':variantSizeId/movimentacoes')
  createMovement(
    @Req() req: AuthenticatedRequest,
    @Param('variantSizeId', ParseIntPipe) variantSizeId: number,
    @Body() data: CreateStockMovementDto,
  ) {
    return this.stockMovementService.execute(req.user, variantSizeId, data);
  }
}
