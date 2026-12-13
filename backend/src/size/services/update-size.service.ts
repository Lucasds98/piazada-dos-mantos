import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { CreateSizeDto } from '../dto/create-size.dto';

@Injectable()
export class UpdateSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(id: number, data: Partial<CreateSizeDto>) {
    const size = await this.prisma.size.findUnique({
      where: { id },
    });

    if (!size) {
      throw new NotFoundException('Tamanho não encontrado.');
    }

    if (data.nome !== undefined || data.slug !== undefined) {
      const existingSize = await this.prisma.size.findFirst({
        where: {
          AND: [
            {
              id: {
                not: id,
              },
            },
            {
              OR: [
                ...(data.nome !== undefined ? [{ nome: data.nome }] : []),
                ...(data.slug !== undefined ? [{ slug: data.slug }] : []),
              ],
            },
          ],
        },
      });

      if (existingSize) {
        throw new ConflictException(
          'Já existe outro tamanho com este nome ou slug.',
        );
      }
    }

    return this.prisma.size.update({
      where: { id },
      data: {
        ...(data.nome !== undefined && {
          nome: data.nome,
        }),

        ...(data.slug !== undefined && {
          slug: data.slug,
        }),

        ...(data.codigoFornecedor !== undefined && {
          codigoFornecedor: data.codigoFornecedor,
        }),

        ...(data.ordem !== undefined && {
          ordem: data.ordem,
        }),

        ...(data.ativo !== undefined && {
          ativo: data.ativo,
        }),
      },
    });
  }
}
