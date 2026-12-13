import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';
import { ProductRelationsValidator } from './validators/product-relations.validator';
import { MediaModule } from '../media/media.module';
import { FindProductService } from './services/find-product.service';
import { CreateProductService } from './services/create-product.service';
import { UpdateProductService } from './services/update-product.service';
import { DeleteProductService } from './services/delete-product.service';
import { UploadProductImagesService } from './services/upload-product-images.service';
import { ProductVariantModule } from './product-variant.module';
import { SettingsModule } from '../settings/settings.module';
import { PriceCalculationService } from '../settings/price-calculation.service';

@Module({
  imports: [MediaModule, ProductVariantModule, SettingsModule],
  controllers: [ProductController],
  providers: [
    PrismaService,
    ProductService,
    ProductRelationsValidator,
    FindProductService,
    CreateProductService,
    UpdateProductService,
    DeleteProductService,
    UploadProductImagesService,
    PriceCalculationService,
  ],
  exports: [ProductService, PriceCalculationService],
})
export class ProductModule {}
