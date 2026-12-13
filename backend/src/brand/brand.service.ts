import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

@Injectable()
export class BrandService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.brand.findMany({
      orderBy: {
        nome: 'asc',
      },
    });
  }

  async findOne(id: number) {
    const brand = await this.prisma.brand.findUnique({
      where: {
        id,
      },
    });

    if (!brand) {
      throw new NotFoundException('Marca não encontrada.');
    }

    return brand;
  }

  async create(data: CreateBrandDto) {
    const exists = await this.prisma.brand.findFirst({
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
        'Já existe uma marca com esse nome ou slug.',
      );
    }

    return this.prisma.brand.create({
      data,
    });
  }

  async update(id: number, data: UpdateBrandDto) {
    await this.findOne(id);

    return this.prisma.brand.update({
      where: {
        id,
      },
      data,
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    return this.prisma.brand.delete({
      where: {
        id,
      },
    });
  }
}
