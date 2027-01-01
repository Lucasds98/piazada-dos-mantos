import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FindSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.size.findMany({
      orderBy: [
        {
          grade: 'asc',
        },
        {
          ordem: 'asc',
        },
        {
          nome: 'asc',
        },
      ],
    });
  }

  async findOne(id: number) {
    const size = await this.prisma.size.findUnique({
      where: {
        id,
      },
    });

    if (!size) {
      throw new NotFoundException('Tamanho não encontrado.');
    }

    return size;
  }
}
