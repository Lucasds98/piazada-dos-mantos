import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

/*
 * O código da pasta é único POR TIME (@@unique([teamId, folder]) no schema):
 * times diferentes podem usar o mesmo código.
 */

function folderConflict(message: string) {
  return new ConflictException({
    statusCode: 409,
    code: 'PASTA_DUPLICADA',
    message,
  });
}

const PASTA_EM_USO =
  'Este código de pasta já está cadastrado para este time. Informe outro código.';

// O produto excluído não aparece na lista, mas continua reservando o código
const PASTA_DE_EXCLUIDO =
  'Este código de pasta pertence a um produto excluído deste time. Informe outro código.';

/** 409 se outro produto do mesmo time já usa o código. */
export async function assertFolderAvailable(
  prisma: PrismaService,
  { teamId, folder }: { teamId: number; folder: string },
  ignoreProductId?: number,
): Promise<void> {
  const existing = await prisma.product.findUnique({
    where: { teamId_folder: { teamId, folder } },
    select: { id: true, deletedAt: true },
  });

  if (!existing || existing.id === ignoreProductId) return;

  throw folderConflict(existing.deletedAt ? PASTA_DE_EXCLUIDO : PASTA_EM_USO);
}

/**
 * Dois cadastros simultâneos passam pela verificação acima e só o banco barra
 * o segundo: a violação do índice vira o mesmo 409. Outros erros seguem iguais.
 */
export function rethrowFolderConflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    [error.meta?.target].flat().join().includes('folder')
  ) {
    throw folderConflict(PASTA_EM_USO);
  }

  throw error;
}
