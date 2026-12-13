import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { StockModule } from '../stock/stock.module';

import { ProductVariantSizeController } from './product-variant-size.controller';

import { CreateProductVariantSizeService } from './services/create-product-variant-size.service';
import { DeleteProductVariantSizeService } from './services/delete-product-variant-size.service';
import { FindProductVariantSizeService } from './services/find-product-variant-size.service';
import { UpdateProductVariantSizeService } from './services/update-product-variant-size.service';

@Module({
  // Alterações de quantidade passam pelo serviço único de estoque
  imports: [StockModule],
  controllers: [ProductVariantSizeController],
  providers: [
    PrismaService,
    CreateProductVariantSizeService,
    FindProductVariantSizeService,
    UpdateProductVariantSizeService,
    DeleteProductVariantSizeService,
  ],
  exports: [
    CreateProductVariantSizeService,
    FindProductVariantSizeService,
    UpdateProductVariantSizeService,
    DeleteProductVariantSizeService,
  ],
})
export class ProductVariantSizeModule {}
