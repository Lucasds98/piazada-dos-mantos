import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, SizeGrade } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

import { UpdateSizeGradeDto } from '../dto/update-size-grade.dto';
import {
  SIZE_GRADE_INCLUDE,
  SIZE_GRADE_ORDER,
  gradeVersion,
  toGradeResponse,
} from '../size-grade.mapper';
import { lockSizes, normalizeCodigoFornecedor } from '../size.rules';

const EM_USO =
  'está em uso em produtos ou pedidos e não pode ser removido. Desative-o para deixar de vendê-lo.';

/**
 * Salva a grade inteira (inclusões, edições, ordem e remoções) de uma vez:
 * ou tudo é gravado, ou nada. A ordem é a posição na lista e não interfere
 * no preço.
 */
@Injectable()
export class UpdateSizeGradeService {
  constructor(private readonly prisma: PrismaService) {}

  async execute(grade: SizeGrade, data: UpdateSizeGradeDto) {
    this.ensureNomesUnicos(data);

    try {
      return await this.prisma.$transaction((tx) =>
        this.salvar(tx, grade, data),
      );
    } catch (error) {
      // Vinculado a um produto entre a conferência e a exclusão (FK RESTRICT)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(`Um tamanho removido ${EM_USO}`);
      }

      throw error;
    }
  }

  private async salvar(
    tx: Prisma.TransactionClient,
    grade: SizeGrade,
    data: UpdateSizeGradeDto,
  ) {
    await lockSizes(tx);

    const buscar = () =>
      tx.size.findMany({
        where: { grade },
        include: SIZE_GRADE_INCLUDE,
        orderBy: SIZE_GRADE_ORDER,
      });
    const atuais = await buscar();

    if (gradeVersion(atuais) !== data.versao) {
      throw new ConflictException({
        statusCode: 409,
        code: 'CONFLITO_GRADE',
        message:
          'Esta grade foi alterada em outra sessão. Recarregue antes de salvar.',
      });
    }

    this.ensureIdsDaGrade(
      atuais.map((size) => size.id),
      data,
    );

    const porId = new Map(atuais.map((size) => [size.id, size]));

    for (const id of data.removidos) {
      const size = porId.get(id)!;

      if (size._count.variantes > 0) {
        throw new ConflictException(`O tamanho ${size.nome} ${EM_USO}`);
      }
    }

    if (data.removidos.length) {
      await tx.size.deleteMany({ where: { id: { in: data.removidos } } });
    }

    // Nome provisório para quem muda de nome: permite trocar nomes entre si
    // (M ↔ G) sem esbarrar no índice único no meio da gravação
    for (const { id, nome } of data.tamanhos) {
      if (id !== undefined && porId.get(id)!.nome !== nome) {
        await tx.size.update({
          where: { id },
          data: { nome: `__renomeando_${id}` },
        });
      }
    }

    for (const [indice, item] of data.tamanhos.entries()) {
      const campos = {
        nome: item.nome,
        codigoFornecedor: normalizeCodigoFornecedor(item.codigoFornecedor),
        ordem: indice + 1,
        ativo: item.ativo,
        especial: item.especial,
        adicional: item.especial ? (item.adicional ?? null) : null,
      };

      if (item.id !== undefined) {
        await tx.size.update({ where: { id: item.id }, data: campos });
      } else {
        await tx.size.create({
          data: {
            ...campos,
            grade,
            slug: await this.gerarSlug(tx, grade, item.nome),
          },
        });
      }
    }

    return toGradeResponse(grade, await buscar());
  }

  private ensureNomesUnicos({ tamanhos }: UpdateSizeGradeDto) {
    const vistos = new Set<string>();

    for (const { nome } of tamanhos) {
      const chave = nome.toLowerCase();

      if (vistos.has(chave)) {
        throw new BadRequestException(
          `O tamanho ${nome} está repetido nesta grade.`,
        );
      }

      vistos.add(chave);
    }
  }

  /** Cada tamanho atual precisa aparecer uma vez: mantido ou removido. */
  private ensureIdsDaGrade(
    atuais: number[],
    { tamanhos, removidos }: UpdateSizeGradeDto,
  ) {
    const enviados = [
      ...tamanhos.flatMap(({ id }) => (id === undefined ? [] : [id])),
      ...removidos,
    ];
    const unicos = new Set(enviados);

    if (
      enviados.length !== atuais.length ||
      unicos.size !== atuais.length ||
      atuais.some((id) => !unicos.has(id))
    ) {
      throw new BadRequestException(
        'A lista enviada não corresponde aos tamanhos desta grade.',
      );
    }
  }

  /** O slug é único nas duas grades e não muda quando o tamanho é editado. */
  private async gerarSlug(
    tx: Prisma.TransactionClient,
    grade: SizeGrade,
    nome: string,
  ) {
    const texto =
      nome
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'tamanho';
    const base = grade === SizeGrade.INFANTIL ? `infantil-${texto}` : texto;

    for (let numero = 1; ; numero += 1) {
      const slug = numero === 1 ? base : `${base}-${numero}`;

      if (!(await tx.size.findUnique({ where: { slug } }))) return slug;
    }
  }
}
