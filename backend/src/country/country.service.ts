import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCountryDto } from './dto/create-country.dto';
import { UpdateCountryDto } from './dto/update-country.dto';

@Injectable()
export class CountryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.country.findMany({
      orderBy: {
        nome: 'asc',
      },
    });
  }

  async findOne(id: number) {
    const country = await this.prisma.country.findUnique({
      where: {
        id,
      },
    });

    if (!country) {
      throw new NotFoundException('País não encontrado.');
    }

    return country;
  }

  async create(data: CreateCountryDto) {
    const exists = await this.prisma.country.findFirst({
      where: {
        OR: [
          {
            nome: data.nome,
          },
          {
            slug: data.slug,
          },
          {
            codigo: data.codigo,
          },
        ],
      },
    });

    if (exists) {
      throw new BadRequestException(
        'Já existe um país com esse nome, slug ou código.',
      );
    }

    return this.prisma.country.create({
      data,
    });
  }

  async update(id: number, data: UpdateCountryDto) {
    await this.findOne(id);

    return this.prisma.country.update({
      where: {
        id,
      },
      data,
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.country.delete({
      where: {
        id,
      },
    });
  }
}
