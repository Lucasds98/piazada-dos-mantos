import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { ImageFilesInterceptor } from '../storage/image-files.interceptor';
import type { UploadedImageFile } from '../storage/image-upload.rules';
import { VARIANT_IMAGES_MAX } from '../product-variant/services/upload-product-variant-images.service';
import { VARIANT_PHOTOS_MAX } from '../product-variant/services/upload-product-variant-photos.service';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';

import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { UpdateProductVariantDto } from './dto/update-product-variant.dto';

import { CreateProductVariantService } from './services/create-product-variant.service';
import { DeleteProductVariantService } from './services/delete-product-variant.service';
import { FindProductVariantService } from './services/find-product-variant.service';
import { UpdateProductVariantService } from './services/update-product-variant.service';

import { DeleteProductVariantImageService } from '../product-variant/services/delete-product-variant-image.service';
import { DeleteProductVariantPhotoService } from '../product-variant/services/delete-product-variant-photo.service';
import { FindProductVariantImagesService } from '../product-variant/services/find-product-variant-images.service';
import { FindProductVariantPhotosService } from '../product-variant/services/find-product-variant-photos.service';
import { SetProductVariantPrincipalImageService } from '../product-variant/services/set-product-variant-principal-image.service';
import { UploadProductVariantImagesService } from '../product-variant/services/upload-product-variant-images.service';
import { UploadProductVariantPhotosService } from '../product-variant/services/upload-product-variant-photos.service';

import { CreateProductVariantPatchService } from '../product-variant/services/create-product-variant-patch.service';
import { FindProductVariantPatchesService } from '../product-variant/services/find-product-variant-patches.service';
import { UpdateProductVariantPatchService } from '../product-variant/services/update-product-variant-patch.service';
import { DeleteProductVariantPatchService } from '../product-variant/services/delete-product-variant-patch.service';

import { CreateProductVariantPatchDto } from '../product-variant/dto/create-product-variant-patch.dto';
import { UpdateProductVariantPatchDto } from '../product-variant/dto/update-product-variant-patch.dto';

import { PriceCalculationService } from '../settings/price-calculation.service';

@Controller('products/:productId/variants')
export class ProductVariantController {
  constructor(
    private readonly findProductVariantService: FindProductVariantService,
    private readonly createProductVariantService: CreateProductVariantService,
    private readonly updateProductVariantService: UpdateProductVariantService,
    private readonly deleteProductVariantService: DeleteProductVariantService,

    private readonly uploadProductVariantImagesService: UploadProductVariantImagesService,
    private readonly findProductVariantImagesService: FindProductVariantImagesService,
    private readonly deleteProductVariantImageService: DeleteProductVariantImageService,
    private readonly setProductVariantPrincipalImageService: SetProductVariantPrincipalImageService,

    private readonly uploadProductVariantPhotosService: UploadProductVariantPhotosService,
    private readonly findProductVariantPhotosService: FindProductVariantPhotosService,
    private readonly deleteProductVariantPhotoService: DeleteProductVariantPhotoService,

    private readonly createProductVariantPatchService: CreateProductVariantPatchService,
    private readonly findProductVariantPatchesService: FindProductVariantPatchesService,
    private readonly updateProductVariantPatchService: UpdateProductVariantPatchService,
    private readonly deleteProductVariantPatchService: DeleteProductVariantPatchService,
    private readonly priceCalculationService: PriceCalculationService,
  ) {}

  @Get()
  findAll(@Param('productId', ParseIntPipe) productId: number) {
    return this.findProductVariantService.findAll(productId);
  }

  @Get(':variantId')
  findOne(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.findProductVariantService.findOne(productId, variantId);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post()
  create(
    @Param('productId', ParseIntPipe) productId: number,
    @Body() data: CreateProductVariantDto,
  ) {
    return this.createProductVariantService.execute(productId, data);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch(':variantId')
  update(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() data: UpdateProductVariantDto,
  ) {
    return this.updateProductVariantService.execute(productId, variantId, data);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':variantId')
  remove(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.deleteProductVariantService.execute(productId, variantId);
  }

  @Get(':variantId/images')
  findImages(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.findProductVariantImagesService.execute(productId, variantId);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post(':variantId/images')
  @UseInterceptors(ImageFilesInterceptor(VARIANT_IMAGES_MAX))
  uploadImages(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @UploadedFiles() files: UploadedImageFile[],
  ) {
    return this.uploadProductVariantImagesService.execute(
      productId,
      variantId,
      files,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch(':variantId/images/:imageId/principal')
  setPrincipal(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
  ) {
    return this.setProductVariantPrincipalImageService.execute(
      productId,
      variantId,
      imageId,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':variantId/images/:imageId')
  removeImage(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
  ) {
    return this.deleteProductVariantImageService.execute(
      productId,
      variantId,
      imageId,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post(':variantId/photos')
  @UseInterceptors(ImageFilesInterceptor(VARIANT_PHOTOS_MAX))
  uploadPhotos(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @UploadedFiles() files: UploadedImageFile[],
  ) {
    return this.uploadProductVariantPhotosService.execute(
      productId,
      variantId,
      files,
    );
  }

  @Get(':variantId/photos')
  findPhotos(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.findProductVariantPhotosService.execute(productId, variantId);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':variantId/photos/:photoId')
  removePhoto(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('photoId', ParseIntPipe) photoId: number,
  ) {
    return this.deleteProductVariantPhotoService.execute(
      productId,
      variantId,
      photoId,
    );
  }

  @Get(':variantId/patches')
  findPatches(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.findProductVariantPatchesService.execute(productId, variantId);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post(':variantId/patches')
  createPatch(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() data: CreateProductVariantPatchDto,
  ) {
    return this.createProductVariantPatchService.execute(
      productId,
      variantId,
      data,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch(':variantId/patches/:patchId')
  updatePatch(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('patchId', ParseIntPipe) patchId: number,
    @Body() data: UpdateProductVariantPatchDto,
  ) {
    return this.updateProductVariantPatchService.execute(
      productId,
      variantId,
      patchId,
      data,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':variantId/patches/:patchId')
  removePatch(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('patchId', ParseIntPipe) patchId: number,
  ) {
    return this.deleteProductVariantPatchService.execute(
      productId,
      variantId,
      patchId,
    );
  }

  @Post(':variantId/calculate-price')
  calculatePrice(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body()
    data: {
      productSizeId: number;
      patchId?: number;
      personalizacao?: boolean;
    },
  ) {
    return this.priceCalculationService.execute(
      {
        productId,
        variantId,
        productSizeId: data.productSizeId,
        patchId: data.patchId,
        personalizacao: data.personalizacao,
      },
      { validarPersonalizacao: true },
    );
  }
}
