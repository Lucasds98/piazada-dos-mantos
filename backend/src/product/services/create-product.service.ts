import { BadRequestException, Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { CreateProductDto } from '../dto/create-product.dto';

import { ProductMapper } from '../mapper/product.mapper';
import { ProductRelationsValidator } from '../validators/product-relations.validator';
import { assertFolderAvailable, rethrowFolderConflict } from './product-folder';

@Injectable()
export class CreateProductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relationsValidator: ProductRelationsValidator,
  ) {}

  async execute(data: CreateProductDto) {
    const slugExists = await this.prisma.product.findUnique({
      where: {
        slug: data.slug,
      },
    });

    if (slugExists) {
      throw new BadRequestException('Já existe um produto com este slug.');
    }

    if (data.sku) {
      const skuExists = await this.prisma.product.findFirst({
        where: {
          sku: data.sku,
        },
      });

      if (skuExists) {
        throw new BadRequestException('Já existe um produto com este SKU.');
      }
    }

    await this.relationsValidator.validate(data);

    await assertFolderAvailable(this.prisma, data);

    const product = await this.prisma.product
      .create({
        data,
        include: {
          brand: true,
          category: true,
          team: true,
          season: true,
          competition: true,
          supplier: true,
        },
      })
      .catch(rethrowFolderConflict);

    return ProductMapper.toResponse(product);
  }
}
