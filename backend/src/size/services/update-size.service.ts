import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { UpdateSizeDto } from '../dto/update-size.dto';
import {
  ensureOrdemLivre,
  lockSizes,
  normalizeCodigoFornecedor,
} from '../size.rules';

@Injectable()
export class UpdateSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(id: number, data: UpdateSizeDto) {
    return this.prisma.$transaction(async (tx) => {
      // Conferências e gravação sem outra gravação de tamanho no meio
      await lockSizes(tx);

      const size = await tx.size.findUnique({
        where: { id },
      });

      if (!size) {
        throw new NotFoundException('Tamanho não encontrado.');
      }

      if (data.nome !== undefined || data.slug !== undefined) {
        const existingSize = await tx.size.findFirst({
          where: {
            AND: [
              {
                id: {
                  not: id,
                },
              },
              {
                OR: [
                  ...(data.nome !== undefined
                    ? [{ grade: size.grade, nome: data.nome }]
                    : []),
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

      // Só confere quando a ordem muda: editar outros campos de um registro
      // antigo que já repete a ordem continua possível
      if (data.ordem !== undefined && data.ordem !== size.ordem) {
        await ensureOrdemLivre(tx, size.grade, data.ordem, id);
      }

      return tx.size.update({
        where: { id },
        data: {
          ...(data.nome !== undefined && {
            nome: data.nome,
          }),

          ...(data.slug !== undefined && {
            slug: data.slug,
          }),

          // null ou vazio limpa o código
          ...(data.codigoFornecedor !== undefined && {
            codigoFornecedor: normalizeCodigoFornecedor(data.codigoFornecedor),
          }),

          ...(data.ordem !== undefined && {
            ordem: data.ordem,
          }),

          ...(data.ativo !== undefined && {
            ativo: data.ativo,
          }),
        },
      });
    });
  }
}
