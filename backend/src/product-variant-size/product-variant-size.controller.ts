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
import { AdminGuard } from '../auth/guards/admin.guard';

import { CreateProductVariantSizeDto } from './dto/create-product-variant-size.dto';
import { UpdateProductVariantSizeDto } from './dto/update-product-variant-size.dto';

import { CreateProductVariantSizeService } from './services/create-product-variant-size.service';
import { DeleteProductVariantSizeService } from './services/delete-product-variant-size.service';
import { FindProductVariantSizeService } from './services/find-product-variant-size.service';
import { UpdateProductVariantSizeService } from './services/update-product-variant-size.service';

type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

@Controller('products/:productId/variants/:variantId/sizes')
export class ProductVariantSizeController {
  constructor(
    private readonly createProductVariantSizeService: CreateProductVariantSizeService,
    private readonly findProductVariantSizeService: FindProductVariantSizeService,
    private readonly updateProductVariantSizeService: UpdateProductVariantSizeService,
    private readonly deleteProductVariantSizeService: DeleteProductVariantSizeService,
  ) {}

  @Get()
  findAll(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.findProductVariantSizeService.findAll(productId, variantId);
  }

  @Get(':variantSizeId')
  findOne(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('variantSizeId', ParseIntPipe) variantSizeId: number,
  ) {
    return this.findProductVariantSizeService.findOne(
      productId,
      variantId,
      variantSizeId,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() data: CreateProductVariantSizeDto,
  ) {
    return this.createProductVariantSizeService.execute(
      productId,
      variantId,
      data,
      req.user,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch(':variantSizeId')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('variantSizeId', ParseIntPipe) variantSizeId: number,
    @Body() data: UpdateProductVariantSizeDto,
  ) {
    return this.updateProductVariantSizeService.execute(
      productId,
      variantId,
      variantSizeId,
      data,
      req.user,
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':variantSizeId')
  remove(
    @Param('productId', ParseIntPipe) productId: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Param('variantSizeId', ParseIntPipe) variantSizeId: number,
  ) {
    return this.deleteProductVariantSizeService.execute(
      productId,
      variantId,
      variantSizeId,
    );
  }
}
