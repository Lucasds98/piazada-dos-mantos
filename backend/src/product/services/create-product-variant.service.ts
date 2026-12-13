import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ProductAvailability,
  ProductVariantModel,
  SleeveType,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductVariantDto } from '../dto/create-product-variant.dto';
import { ProductVariantRulesValidator } from '../validators/product-variant-rules.validator';

@Injectable()
export class CreateProductVariantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rules: ProductVariantRulesValidator,
  ) {}

  async execute(productId: number, data: CreateProductVariantDto) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        deletedAt: null,
      },
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    /*
     * Busca as variantes existentes do produto.
     */
    const existingVariants = await this.prisma.productVariant.findMany({
      where: {
        productId,
      },
      select: {
        id: true,
        modelo: true,
      },
    });

    const hasRetro = existingVariants.some(
      (variant) => variant.modelo === ProductVariantModel.RETRO,
    );

    /*
     * RETRO é exclusivo.
     */
    if (
      data.modelo === ProductVariantModel.RETRO &&
      existingVariants.length > 0
    ) {
      throw new BadRequestException(
        'A variante RETRO é exclusiva e não pode coexistir com outros modelos.',
      );
    }

    if (data.modelo !== ProductVariantModel.RETRO && hasRetro) {
      throw new BadRequestException(
        'Não é possível adicionar outros modelos porque este produto possui uma variante RETRO.',
      );
    }

    /*
     * disponibilidade é legado: o modo de venda é calculado por tamanho
     * (estoque + aceitaEncomenda). Continua gravada só por compatibilidade.
     */
    const disponibilidade =
      data.disponibilidade ?? ProductAvailability.PRONTA_ENTREGA;

    /*
     * Prazo da encomenda da versão (usado pelos tamanhos que aceitam
     * encomenda), independente da disponibilidade legada.
     */
    const prazoDias = data.prazoDias ?? null;

    /*
     * SKU obrigatório e único, preço para variante ativa e
     * modelo + manga sem duplicidade entre variantes ativas.
     */
    const sku = this.rules.normalizeSku(data.sku);
    const ativo = data.ativo ?? true;
    const manga = data.manga ?? SleeveType.SHORT;

    this.rules.ensurePriceForActive(ativo, data.preco);

    await this.rules.ensureSkuAvailable(sku);

    await this.rules.ensureUniqueModelAndSleeve({
      productId,
      modelo: data.modelo,
      manga,
      ativo,
    });

    /*
     * Cria a variante.
     */
    const variant = await this.prisma.productVariant.create({
      data: {
        productId,

        nome: data.nome,
        sku,
        modelo: data.modelo,
        descricao: data.descricao,
        preco: data.preco,

        manga,

        disponibilidade,
        prazoDias,

        ativo,
        ordem: data.ordem ?? 0,
      },
    });

    return variant;
  }
}
