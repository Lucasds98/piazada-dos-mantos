import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { UpdateProductDto } from '../dto/update-product.dto';

import { ProductMapper } from '../mapper/product.mapper';
import { ProductRelationsValidator } from '../validators/product-relations.validator';
import { assertFolderAvailable, rethrowFolderConflict } from './product-folder';

@Injectable()
export class UpdateProductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relationsValidator: ProductRelationsValidator,
  ) {}

  async execute(id: number, data: UpdateProductDto) {
    const exists = await this.prisma.product.findUnique({
      where: {
        id,
      },
    });

    if (!exists) {
      throw new NotFoundException('Produto não encontrado.');
    }

    if (data.slug) {
      const slugExists = await this.prisma.product.findFirst({
        where: {
          slug: data.slug,
          NOT: {
            id,
          },
        },
      });

      if (slugExists) {
        throw new BadRequestException('Já existe um produto com este slug.');
      }
    }

    if (data.sku) {
      const skuExists = await this.prisma.product.findFirst({
        where: {
          sku: data.sku,
          NOT: {
            id,
          },
        },
      });

      if (skuExists) {
        throw new BadRequestException('Já existe um produto com este SKU.');
      }
    }

    await this.relationsValidator.validate(data);

    // Trocar só o time ou só o código também pode gerar conflito
    await assertFolderAvailable(
      this.prisma,
      {
        teamId: data.teamId ?? exists.teamId,
        folder: data.folder ?? exists.folder,
      },
      id,
    );

    const product = await this.prisma.product
      .update({
        where: {
          id,
        },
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
