import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

import { CreateTeamDto } from './dto/create-team.dto';
import { ListAdminTeamsQueryDto } from './dto/list-admin-teams-query.dto';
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

  /**
   * Listagem paginada do admin. Filtros combinados (E): busca no nome sem
   * diferenciar maiúsculas/minúsculas, país e liga do time e esporte da liga
   * (o time não tem esporte próprio). Ordem estável: nome e depois id.
   */
  async findAdminPage(query: ListAdminTeamsQueryDto) {
    const { page, limit, search, countryId, sportId, leagueId } = query;

    const where: Prisma.TeamWhereInput = {
      ...(search && {
        nome: { contains: search, mode: Prisma.QueryMode.insensitive },
      }),
      ...(countryId && { countryId }),
      ...(leagueId && { leagueId }),
      ...(sportId && { league: { sportId } }),
    };

    const [items, total] = await Promise.all([
      this.prisma.team.findMany({
        where,
        include: {
          league: { include: { sport: true } },
          country: true,
        },
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.team.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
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
