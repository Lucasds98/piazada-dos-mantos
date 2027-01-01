import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductType } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { gradeDoProduto } from '../../size/size-grade';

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

    if (data.tipo !== undefined) {
      await this.ensureTrocaDeGrade(id, exists.tipo, data.tipo);
    }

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

  /**
   * Trocar entre KIT_INFANTIL e os demais tipos muda a grade de tamanhos. Os
   * tamanhos da grade anterior saem da loja, mas continuam guardados (SKU e
   * pedidos). Com estoque ou reserva a troca é recusada: as unidades
   * ficariam sem venda.
   */
  private async ensureTrocaDeGrade(
    id: number,
    atual: ProductType | null,
    novo: ProductType | null,
  ) {
    const gradeAnterior = gradeDoProduto(atual);

    if (gradeAnterior === gradeDoProduto(novo)) return;

    const comEstoque = await this.prisma.productVariantSize.findMany({
      where: {
        variant: { productId: id },
        size: { grade: gradeAnterior },
        estoque: {
          OR: [{ quantidade: { gt: 0 } }, { reservado: { gt: 0 } }],
        },
      },
      select: { size: { select: { nome: true } } },
      orderBy: { size: { ordem: 'asc' } },
    });

    if (comEstoque.length) {
      const nomes = [...new Set(comEstoque.map((item) => item.size.nome))];

      throw new ConflictException(
        `Não é possível trocar o tipo: há estoque ou reserva nos tamanhos ${nomes.join(', ')} da grade atual. Zere o estoque desses tamanhos antes.`,
      );
    }
  }
}
