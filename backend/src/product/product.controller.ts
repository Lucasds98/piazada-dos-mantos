import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';

import { FilesInterceptor } from '@nestjs/platform-express';

import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

import { ProductService } from './product.service';

import { UploadProductImagesService } from './services/upload-product-images.service';

@Controller('products')
export class ProductController {
  constructor(
    private readonly productService: ProductService,
    private readonly uploadProductImagesService: UploadProductImagesService,
  ) {}

  @Get()
  findAll(
    @Query('teamId', new ParseIntPipe({ optional: true })) teamId?: number,
  ) {
    return this.productService.findAll(teamId);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.productService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post()
  create(@Body() data: CreateProductDto) {
    return this.productService.create(data);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateProductDto,
  ) {
    return this.productService.update(id, data);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post(':id/images')
  @UseInterceptors(FilesInterceptor('files', 5))
  uploadImages(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles() files: any[],
  ) {
    return this.uploadProductImagesService.execute(id, files);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.productService.remove(id);
  }
}
