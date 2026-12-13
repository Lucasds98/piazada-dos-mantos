import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DeleteSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(id: number) {
    const size = await this.prisma.size.findUnique({
      where: { id },
      include: {
        variantes: true,
      },
    });

    if (!size) {
      throw new NotFoundException('Tamanho não encontrado.');
    }

    if (size.variantes.length > 0) {
      throw new ConflictException(
        'Não é possível excluir um tamanho que está vinculado a variantes de produtos.',
      );
    }

    await this.prisma.size.delete({
      where: { id },
    });

    return {
      success: true,
      message: 'Tamanho removido com sucesso.',
    };
  }
}
