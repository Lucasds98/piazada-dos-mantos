import { createHash } from 'crypto';

import { Prisma, SizeGrade } from '@prisma/client';

export const SIZE_GRADE_INCLUDE = {
  _count: { select: { variantes: true } },
} satisfies Prisma.SizeInclude;

export const SIZE_GRADE_ORDER = [
  { ordem: 'asc' },
  { id: 'asc' },
] satisfies Prisma.SizeOrderByWithRelationInput[];

type GradeSize = Prisma.SizeGetPayload<{ include: typeof SIZE_GRADE_INCLUDE }>;

/**
 * Identifica o conteúdo da grade: se mudou desde que o admin a abriu, a
 * gravação é recusada. O uso em produtos não conta (muda sem editar a grade).
 */
export function gradeVersion(sizes: GradeSize[]): string {
  const conteudo = sizes.map((size) => [
    size.id,
    size.nome,
    size.codigoFornecedor,
    size.ordem,
    size.ativo,
    size.especial,
    size.adicional === null ? null : Number(size.adicional),
  ]);

  return createHash('sha256').update(JSON.stringify(conteudo)).digest('hex');
}

export function toGradeResponse(grade: SizeGrade, sizes: GradeSize[]) {
  return {
    grade,
    versao: gradeVersion(sizes),
    tamanhos: sizes.map((size) => ({
      id: size.id,
      nome: size.nome,
      codigoFornecedor: size.codigoFornecedor,
      ordem: size.ordem,
      ativo: size.ativo,
      especial: size.especial,
      adicional: size.adicional === null ? null : Number(size.adicional),
      // Versões de produto que oferecem o tamanho (com pedidos, o vínculo é
      // mantido): em uso, não pode ser removido
      versoesVinculadas: size._count.variantes,
    })),
  };
}
