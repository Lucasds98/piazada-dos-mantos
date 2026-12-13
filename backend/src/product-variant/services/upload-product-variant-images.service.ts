import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import * as fs from 'fs';
import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';
import { generateFileName } from '../../media/utils/file-name.util';

@Injectable()
export class UploadProductVariantImagesService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(productId: number, variantId: number, files: any[]) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        productId,
        product: {
          deletedAt: null,
        },
      },
      include: {
        product: {
          include: {
            team: {
              include: {
                league: {
                  include: {
                    country: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variante não encontrada.');
    }

    if (!files || files.length === 0) {
      throw new BadRequestException('Nenhuma imagem foi enviada.');
    }

    const product = variant.product;

    const destination = path.resolve(
      process.cwd(),
      '..',
      'public',
      'images',
      product.team.league.country.slug,
      product.team.league.slug,
      product.team.slug,
      product.folder,
      'variants',
      String(variant.id),
    );

    console.log('====================================');
    console.log('1 - UPLOAD DE IMAGENS DA VARIANTE');
    console.log('Product ID:', productId);
    console.log('Variant ID:', variantId);
    console.log('Destination:', destination);
    console.log('Files:', files.length);
    console.log('====================================');

    // Cria a pasta caso não exista
    if (!fs.existsSync(destination)) {
      fs.mkdirSync(destination, {
        recursive: true,
      });

      console.log('2 - Pasta criada');
    }

    // Remove arquivos físicos antigos
    const oldFiles = fs.readdirSync(destination);

    console.log('3 - Arquivos antigos:', oldFiles);

    for (const file of oldFiles) {
      const filePath = path.join(destination, file);

      if (fs.statSync(filePath).isFile()) {
        fs.unlinkSync(filePath);
      }
    }

    console.log('4 - Arquivos antigos removidos');

    // Remove registros antigos da variante
    await this.prisma.variantImage.deleteMany({
      where: {
        variantId,
      },
    });

    console.log('5 - Registros antigos removidos');

    // Salva as novas imagens
    const uploaded: string[] = [];

    for (let index = 0; index < files.length; index++) {
      const file = files[index];

      const fileName = generateFileName(index, file.originalname);

      const fullPath = path.join(destination, fileName);

      fs.writeFileSync(fullPath, file.buffer);

      uploaded.push(fileName);

      console.log(`6 - Arquivo ${index + 1} salvo:`, fileName);
    }

    // Cria os registros no banco
    for (let index = 0; index < uploaded.length; index++) {
      const fileName = uploaded[index];

      const url =
        `/images/${product.team.league.country.slug}` +
        `/${product.team.league.slug}` +
        `/${product.team.slug}` +
        `/${product.folder}` +
        `/variants/${variant.id}/${fileName}`;

      await this.prisma.variantImage.create({
        data: {
          variantId,
          url,
          ordem: index,
          principal: index === 0,
        },
      });

      console.log(`7 - Registro ${index + 1} criado:`, url);
    }

    console.log('8 - Upload da variante finalizado');

    return {
      success: true,
      variantId,
      total: uploaded.length,
      files: uploaded,
    };
  }
}
