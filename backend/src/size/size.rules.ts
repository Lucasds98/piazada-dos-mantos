import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/**
 * pg_advisory_xact_lock(classe, objeto): gravações de tamanhos em fila.
 * A ordem não tem índice único no banco; a trava transacional faz a
 * conferência "ordem livre" e a gravação acontecerem sem outra gravação de
 * tamanho no meio (inclusive entre instâncias da API). Classes em uso:
 * 74201 (expiração de pedidos), 74202 (pedidos por cliente).
 */
export const LOCK_TAMANHOS = { classe: 74203, objeto: 1 } as const;

export async function lockSizes(tx: Prisma.TransactionClient) {
  await tx.$executeRaw(
    Prisma.sql`SELECT pg_advisory_xact_lock(${LOCK_TAMANHOS.classe}::int, ${LOCK_TAMANHOS.objeto}::int)`,
  );
}

/**
 * A ordem define a posição na grade e o adicional (ordem > 5): dois
 * tamanhos não podem ter a mesma. Deve rodar depois de lockSizes.
 */
export async function ensureOrdemLivre(
  tx: Prisma.TransactionClient,
  ordem: number,
  ignoreId?: number,
) {
  const ocupado = await tx.size.findFirst({
    where: {
      ordem,
      ...(ignoreId !== undefined && { id: { not: ignoreId } }),
    },
    select: { id: true, nome: true },
  });

  if (ocupado) {
    throw new ConflictException(
      `A posição ${ordem} já é usada pelo tamanho ${ocupado.nome}.`,
    );
  }
}

/** Código do fornecedor é opcional: vazio (ou só espaços) vira null. */
export function normalizeCodigoFornecedor(
  value: string | null | undefined,
): string | null {
  const texto = value?.trim();

  return texto ? texto : null;
}
