import {
  Body,
  Controller,
  Delete,
  Get,
  GoneException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';

import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

import { ProductService } from './product.service';

@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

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
  uploadImages(): never {
    // Upload legado (gravava em disco local e só guardava o nome do arquivo).
    // As imagens agora são enviadas por versão: POST
    // /products/:productId/variants/:variantId/images. Imagens antigas
    // continuam sendo lidas; nada é apagado.
    throw new GoneException(
      'O envio de imagens do produto foi desativado. Envie as imagens pela versão (variante) do produto.',
    );
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.productService.remove(id);
  }
}
