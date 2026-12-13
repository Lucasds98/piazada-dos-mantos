import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { FindStockService } from './services/find-stock.service';
import { StockMovementService } from './services/stock-movement.service';
import { StockController } from './stock.controller';

@Module({
  controllers: [StockController],
  providers: [PrismaService, FindStockService, StockMovementService],
  // Fonte única das alterações de quantidade (usada também pelo produto)
  exports: [StockMovementService],
})
export class StockModule {}
