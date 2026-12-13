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
export class UploadProductVariantPhotosService {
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
      throw new BadRequestException('Nenhuma foto foi enviada.');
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
      'photos',
    );

    console.log('====================================');
    console.log('1 - UPLOAD DE FOTOS DA VARIANTE');
    console.log('Product ID:', productId);
    console.log('Variant ID:', variantId);
    console.log('Destination:', destination);
    console.log('Files:', files.length);
    console.log('====================================');

    if (!fs.existsSync(destination)) {
      fs.mkdirSync(destination, {
        recursive: true,
      });

      console.log('2 - Pasta criada');
    }

    const oldFiles = fs.readdirSync(destination);

    console.log('3 - Fotos antigas:', oldFiles);

    for (const file of oldFiles) {
      const filePath = path.join(destination, file);

      if (fs.statSync(filePath).isFile()) {
        fs.unlinkSync(filePath);
      }
    }

    console.log('4 - Fotos antigas removidas');

    await this.prisma.productVariantPhoto.deleteMany({
      where: {
        variantId,
      },
    });

    console.log('5 - Registros antigos removidos');

    const uploaded: string[] = [];

    for (let index = 0; index < files.length; index++) {
      const file = files[index];

      const fileName = generateFileName(index, file.originalname);

      const fullPath = path.join(destination, fileName);

      fs.writeFileSync(fullPath, file.buffer);

      uploaded.push(fileName);

      console.log(`6 - Foto ${index + 1} salva:`, fileName);
    }

    for (let index = 0; index < uploaded.length; index++) {
      const fileName = uploaded[index];

      const url =
        `/images/${product.team.league.country.slug}` +
        `/${product.team.league.slug}` +
        `/${product.team.slug}` +
        `/${product.folder}` +
        `/variants/${variant.id}/photos/${fileName}`;

      await this.prisma.productVariantPhoto.create({
        data: {
          variantId,
          url,
          ordem: index,
        },
      });

      console.log(`7 - Registro ${index + 1} criado:`, url);
    }

    console.log('8 - Upload das fotos finalizado');

    return {
      success: true,
      variantId,
      total: uploaded.length,
      files: uploaded,
    };
  }
}
