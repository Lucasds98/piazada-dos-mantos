import { ConflictException, Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { CreateSizeDto } from '../dto/create-size.dto';

@Injectable()
export class CreateSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(data: CreateSizeDto) {
    const existingSize = await this.prisma.size.findFirst({
      where: {
        OR: [{ nome: data.nome }, { slug: data.slug }],
      },
    });

    if (existingSize) {
      throw new ConflictException(
        'Já existe um tamanho com este nome ou slug.',
      );
    }

    return this.prisma.size.create({
      data: {
        nome: data.nome,
        slug: data.slug,
        codigoFornecedor: data.codigoFornecedor,
        ordem: data.ordem,
        ativo: data.ativo ?? true,
      },
    });
  }
}
