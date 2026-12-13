import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';

@Injectable()
export class TeamService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.team.findMany({
      include: {
        league: true,
        country: true,
      },
      orderBy: {
        nome: 'asc',
      },
    });
  }

  async findOne(id: number) {
    const team = await this.prisma.team.findUnique({
      where: {
        id,
      },
      include: {
        league: true,
        country: true,
      },
    });

    if (!team) {
      throw new NotFoundException('Time não encontrado.');
    }

    return team;
  }

  async create(data: CreateTeamDto) {
    const exists = await this.prisma.team.findFirst({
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
      throw new BadRequestException('Já existe um time com esse nome ou slug.');
    }

    // return this.prisma.team.create({
    //   data: {
    //     nome: data.nome,
    //     slug: data.slug,
    //     leagueId: data.leagueId,
    //     countryId: data.countryId,
    //   },
    // });
    return this.prisma.team.create({
      data,
    });
  }

  async update(id: number, data: UpdateTeamDto) {
    await this.findOne(id);

    return this.prisma.team.update({
      where: {
        id,
      },
      data,
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.team.delete({
      where: {
        id,
      },
    });
  }
}
