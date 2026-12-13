import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateLeagueDto } from './dto/create-league.dto';
import { UpdateLeagueDto } from './dto/update-league.dto';

@Injectable()
export class LeagueService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.league.findMany({
      include: {
        country: true,
        sport: true,
      },
      orderBy: {
        nome: 'asc',
      },
    });
  }

  async findOne(id: number) {
    const league = await this.prisma.league.findUnique({
      where: {
        id,
      },
      include: {
        country: true,
        sport: true,
      },
    });

    if (!league) {
      throw new NotFoundException('Liga não encontrada.');
    }

    return league;
  }

  async create(data: CreateLeagueDto) {
    const exists = await this.prisma.league.findFirst({
      where: {
        OR: [
          {
            nome: data.nome,
          },
          {
            slug: data.slug,
          },
        ],
      },
    });

    if (exists) {
      throw new BadRequestException(
        'Já existe uma liga com esse nome ou slug.',
      );
    }

    return this.prisma.league.create({
      data,
      include: {
        country: true,
        sport: true,
      },
    });
  }

  async update(id: number, data: UpdateLeagueDto) {
    await this.findOne(id);

    return this.prisma.league.update({
      where: {
        id,
      },
      data,
      include: {
        country: true,
        sport: true,
      },
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.league.delete({
      where: {
        id,
      },
    });
  }
}
