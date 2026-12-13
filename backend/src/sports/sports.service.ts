import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateSportDto } from './dto/create-sport.dto';
import { UpdateSportDto } from './dto/update-sport.dto';

@Injectable()
export class SportsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.sport.findMany({
      orderBy: {
        nome: 'asc',
      },
    });
  }

  async findOne(id: number) {
    const sport = await this.prisma.sport.findUnique({
      where: {
        id,
      },
    });

    if (!sport) {
      throw new NotFoundException('Esporte não encontrado.');
    }

    return sport;
  }

  async create(data: CreateSportDto) {
    const exists = await this.prisma.sport.findFirst({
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
        'Já existe um esporte com esse nome ou slug.',
      );
    }

    return this.prisma.sport.create({
      data,
    });
  }

  async update(id: number, data: UpdateSportDto) {
    await this.findOne(id);

    return this.prisma.sport.update({
      where: {
        id,
      },
      data,
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.sport.delete({
      where: {
        id,
      },
    });
  }
}
