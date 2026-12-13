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
  UseInterceptors,
} from '@nestjs/common';

import { FilesInterceptor } from '@nestjs/platform-express';

import { DeleteProductVariantImageService } from './services/delete-product-variant-image.service';
import { FindProductVariantImagesService } from './services/find-product-variant-images.service';
import { SetProductVariantPrincipalImageService } from './services/set-product-variant-principal-image.service';
import { UploadProductVariantImagesService } from './services/upload-product-variant-images.service';
import { UploadProductVariantPhotosService } from './services/upload-product-variant-photos.service';
import { FindProductVariantPhotosService } from './services/find-product-variant-photos.service';
import { DeleteProductVariantPhotoService } from './services/delete-product-variant-photo.service';
import { CreateProductVariantPatchService } from './services/create-product-variant-patch.service';
import { FindProductVariantPatchesService } from './services/find-product-variant-patches.service';
import { UpdateProductVariantPatchService } from './services/update-product-variant-patch.service';
import { DeleteProductVariantPatchService } from './services/delete-product-variant-patch.service';
import { CreateProductVariantPatchDto } from './dto/create-product-variant-patch.dto';
import { UpdateProductVariantPatchDto } from './dto/update-product-variant-patch.dto';

@Controller('products/:productId/variants')
export class ProductVariantController {
  constructor(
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
  ) {}

  @Get(':variantId/images')
  findImages(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.findProductVariantImagesService.execute(productId, variantId);
  }

  @Post(':variantId/images')
  @UseInterceptors(FilesInterceptor('files', 5))
  uploadImages(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @UploadedFiles() files: any[],
  ) {
    return this.uploadProductVariantImagesService.execute(
      productId,
      variantId,
      files,
    );
  }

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

  @Post(':variantId/photos')
  @UseInterceptors(FilesInterceptor('files', 10))
  uploadPhotos(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @UploadedFiles() files: any[],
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
}
