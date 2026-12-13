import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { ProductVariantModule } from '../product/product-variant.module';

import { CartController } from './cart.controller';
import { AddCartItemService } from './services/add-cart-item.service';
import { ClearCartService } from './services/clear-cart.service';
import { FindCartService } from './services/find-cart.service';
import { RemoveCartItemService } from './services/remove-cart-item.service';
import { UpdateCartItemService } from './services/update-cart-item.service';
import { CartItemRulesValidator } from './validators/cart-item-rules.validator';

@Module({
  // PriceCalculationService (preço oficial) é exportado pelo ProductVariantModule
  imports: [ProductVariantModule],
  controllers: [CartController],
  providers: [
    PrismaService,
    CartItemRulesValidator,
    FindCartService,
    AddCartItemService,
    UpdateCartItemService,
    RemoveCartItemService,
    ClearCartService,
  ],
  // Reutilizados na criação do pedido (revalidação, preço e estoque)
  exports: [FindCartService, CartItemRulesValidator],
})
export class CartModule {}
