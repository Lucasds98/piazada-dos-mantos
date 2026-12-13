import { Injectable, NotFoundException } from '@nestjs/common';

import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';

import { MediaService } from '../../media/services/media.service';

@Injectable()
export class UploadProductImagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  async execute(productId: number, files: any[]) {
    const product = await this.prisma.product.findUnique({
      where: {
        id: productId,
      },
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
    });

    if (!product) {
      throw new NotFoundException('Produto não encontrado.');
    }

    const destination = path.resolve(
      process.cwd(),
      '..',
      'public',
      'images',
      product.team.league.country.slug,
      product.team.league.slug,
      product.team.slug,
      product.folder,
    );

    return this.mediaService.saveFiles(product.id, destination, files);
  }
}
