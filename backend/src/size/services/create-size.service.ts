import { ConflictException, Injectable } from '@nestjs/common';

import { SizeGrade } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

import { CreateSizeDto } from '../dto/create-size.dto';
import {
  ensureOrdemLivre,
  lockSizes,
  normalizeCodigoFornecedor,
} from '../size.rules';

// Cadastro avulso (POST /sizes): sempre na grade adulto. As duas grades são
// administradas por PUT /sizes/grades/:grade
const GRADE = SizeGrade.ADULTO;

@Injectable()
export class CreateSizeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(data: CreateSizeDto) {
    return this.prisma.$transaction(async (tx) => {
      // Conferências e gravação sem outra gravação de tamanho no meio
      await lockSizes(tx);

      const existingSize = await tx.size.findFirst({
        where: {
          OR: [{ grade: GRADE, nome: data.nome }, { slug: data.slug }],
        },
      });

      if (existingSize) {
        throw new ConflictException(
          'Já existe um tamanho com este nome ou slug.',
        );
      }

      await ensureOrdemLivre(tx, GRADE, data.ordem);

      return tx.size.create({
        data: {
          grade: GRADE,
          nome: data.nome,
          slug: data.slug,
          codigoFornecedor: normalizeCodigoFornecedor(data.codigoFornecedor),
          ordem: data.ordem,
          ativo: data.ativo ?? true,
        },
      });
    });
  }
}
