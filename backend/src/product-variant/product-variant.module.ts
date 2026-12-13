import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { ProductVariantController } from './product-variant.controller';

import { UploadProductVariantImagesService } from './services/upload-product-variant-images.service';
import { FindProductVariantImagesService } from './services/find-product-variant-images.service';
import { DeleteProductVariantImageService } from './services/delete-product-variant-image.service';
import { SetProductVariantPrincipalImageService } from './services/set-product-variant-principal-image.service';
import { UploadProductVariantPhotosService } from './services/upload-product-variant-photos.service';
import { FindProductVariantPhotosService } from './services/find-product-variant-photos.service';
import { DeleteProductVariantPhotoService } from './services/delete-product-variant-photo.service';
import { CreateProductVariantPatchService } from './services/create-product-variant-patch.service';
import { FindProductVariantPatchesService } from './services/find-product-variant-patches.service';
import { UpdateProductVariantPatchService } from './services/update-product-variant-patch.service';
import { DeleteProductVariantPatchService } from './services/delete-product-variant-patch.service';

@Module({
  controllers: [ProductVariantController],
  providers: [
    PrismaService,
    UploadProductVariantImagesService,
    FindProductVariantImagesService,
    DeleteProductVariantImageService,
    SetProductVariantPrincipalImageService,
    UploadProductVariantPhotosService,
    FindProductVariantPhotosService,
    DeleteProductVariantPhotoService,
    CreateProductVariantPatchService,
    FindProductVariantPatchesService,
    UpdateProductVariantPatchService,
    DeleteProductVariantPatchService,
  ],
  exports: [
    UploadProductVariantImagesService,
    FindProductVariantImagesService,
    DeleteProductVariantImageService,
    SetProductVariantPrincipalImageService,
    UploadProductVariantPhotosService,
    FindProductVariantPhotosService,
    DeleteProductVariantPhotoService,
    CreateProductVariantPatchService,
    FindProductVariantPatchesService,
    UpdateProductVariantPatchService,
    DeleteProductVariantPatchService,
  ],
})
export class ProductVariantModule {}
