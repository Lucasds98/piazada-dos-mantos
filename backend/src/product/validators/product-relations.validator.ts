import { BadRequestException, Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProductRelationsValidator {
  constructor(private readonly prisma: PrismaService) {}

  async validate(data: {
    brandId?: number;
    categoryId?: number;
    teamId?: number;
    seasonId?: number;
    competitionId?: number;
    supplierId?: number;
  }) {
    const [brand, category, team, season, competition, supplier] =
      await Promise.all([
        data.brandId
          ? this.prisma.brand.findUnique({
              where: { id: data.brandId },
            })
          : Promise.resolve(null),

        data.categoryId
          ? this.prisma.category.findUnique({
              where: { id: data.categoryId },
            })
          : Promise.resolve(null),

        data.teamId
          ? this.prisma.team.findUnique({
              where: { id: data.teamId },
            })
          : Promise.resolve(null),

        data.seasonId
          ? this.prisma.season.findUnique({
              where: { id: data.seasonId },
            })
          : Promise.resolve(null),

        data.competitionId
          ? this.prisma.competition.findUnique({
              where: { id: data.competitionId },
            })
          : Promise.resolve(null),

        data.supplierId
          ? this.prisma.supplier.findUnique({
              where: { id: data.supplierId },
            })
          : Promise.resolve(null),
      ]);

    if (data.brandId && !brand) {
      throw new BadRequestException('Marca não encontrada.');
    }

    if (data.categoryId && !category) {
      throw new BadRequestException('Categoria não encontrada.');
    }

    if (data.teamId && !team) {
      throw new BadRequestException('Time não encontrado.');
    }

    if (data.seasonId && !season) {
      throw new BadRequestException('Temporada não encontrada.');
    }

    if (data.competitionId && !competition) {
      throw new BadRequestException('Competição não encontrada.');
    }

    if (data.supplierId && !supplier) {
      throw new BadRequestException('Fornecedor não encontrado.');
    }
  }
}
