import { Prisma } from '@prisma/client';

/** Deadlock e falha de serialização do PostgreSQL. */
const CONFLICT_SQLSTATES = ['40P01', '40001'];

/**
 * Conflito de concorrência que o PostgreSQL resolveu abortando ESTA
 * transação (deadlock ou serialização): nada dela foi gravado e repetir a
 * transação inteira é seguro.
 *
 * Formas observadas no Prisma 6 (deadlock provocado em banco descartável):
 *   - updateMany/update → PrismaClientUnknownRequestError com "40P01" na
 *     mensagem (não vem como P2034);
 *   - $queryRaw          → P2010 com meta.code "40P01";
 *   - P2034 é o código documentado para o mesmo caso.
 */
export function isTransactionConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2034') return true;

    if (error.code === 'P2010') {
      const code = (error.meta as { code?: unknown } | undefined)?.code;

      return typeof code === 'string' && CONFLICT_SQLSTATES.includes(code);
    }

    return false;
  }

  if (error instanceof Prisma.PrismaClientUnknownRequestError) {
    return CONFLICT_SQLSTATES.some((code) =>
      error.message.includes(`"${code}"`),
    );
  }

  return false;
}
