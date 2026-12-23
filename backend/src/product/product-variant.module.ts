import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { SettingsModule } from '../settings/settings.module';
import { StorageModule } from '../storage/storage.module';

import { ProductVariantController } from './product-variant.controller';

import { CreateProductVariantPatchService } from '../product-variant/services/create-product-variant-patch.service';
import { DeleteProductVariantImageService } from '../product-variant/services/delete-product-variant-image.service';
import { DeleteProductVariantPatchService } from '../product-variant/services/delete-product-variant-patch.service';
import { DeleteProductVariantPhotoService } from '../product-variant/services/delete-product-variant-photo.service';
import { FindProductVariantImagesService } from '../product-variant/services/find-product-variant-images.service';
import { FindProductVariantPatchesService } from '../product-variant/services/find-product-variant-patches.service';
import { FindProductVariantPhotosService } from '../product-variant/services/find-product-variant-photos.service';
import { SetProductVariantPrincipalImageService } from '../product-variant/services/set-product-variant-principal-image.service';
import { UpdateProductVariantPatchService } from '../product-variant/services/update-product-variant-patch.service';
import { UploadProductVariantImagesService } from '../product-variant/services/upload-product-variant-images.service';
import { UploadProductVariantPhotosService } from '../product-variant/services/upload-product-variant-photos.service';
import { FindProductVariantService } from './services/find-product-variant.service';
import { CreateProductVariantService } from './services/create-product-variant.service';
import { UpdateProductVariantService } from './services/update-product-variant.service';
import { DeleteProductVariantService } from './services/delete-product-variant.service';
import { ProductVariantRulesValidator } from './validators/product-variant-rules.validator';
import { PriceCalculationService } from '../settings/price-calculation.service';

@Module({
  imports: [SettingsModule, StorageModule],

  controllers: [ProductVariantController],

  providers: [
    PrismaService,

    FindProductVariantService,
    CreateProductVariantService,
    UpdateProductVariantService,
    DeleteProductVariantService,
    ProductVariantRulesValidator,

    PriceCalculationService,

    CreateProductVariantPatchService,
    FindProductVariantPatchesService,
    UpdateProductVariantPatchService,
    DeleteProductVariantPatchService,

    UploadProductVariantImagesService,
    FindProductVariantImagesService,
    DeleteProductVariantImageService,
    SetProductVariantPrincipalImageService,

    UploadProductVariantPhotosService,
    FindProductVariantPhotosService,
    DeleteProductVariantPhotoService,
  ],

  exports: [FindProductVariantService, PriceCalculationService],
})
export class ProductVariantModule {}
