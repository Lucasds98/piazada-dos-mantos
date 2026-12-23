import { Prisma } from '@prisma/client';

import { isTransactionConflict } from './transaction-conflict';

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('falha', {
    code,
    clientVersion: 'teste',
    meta,
  });

const unknown = (message: string) =>
  new Prisma.PrismaClientUnknownRequestError(message, {
    clientVersion: 'teste',
  });

describe('isTransactionConflict', () => {
  it.each([
    [
      'deadlock em update/updateMany (forma observada no Prisma 6)',
      unknown(
        'ConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { code: "40P01", message: "deadlock detected", severity: "ERROR" }) })',
      ),
    ],
    [
      'falha de serialização em update',
      unknown('QueryError(PostgresError { code: "40001", message: "x" })'),
    ],
    ['deadlock em $queryRaw (P2010)', known('P2010', { code: '40P01' })],
    ['serialização em $queryRaw (P2010)', known('P2010', { code: '40001' })],
    ['P2034 (código documentado)', known('P2034')],
  ])('%s → conflito', (_caso, error) => {
    expect(isTransactionConflict(error)).toBe(true);
  });

  it.each([
    ['P2002 (unicidade)', known('P2002', { target: ['codigo'] })],
    ['P2010 de outro erro SQL', known('P2010', { code: '23505' })],
    ['P2010 sem meta', known('P2010')],
    ['erro desconhecido sem SQLSTATE de conflito', unknown('falha de conexão')],
    ['erro desconhecido citando 40P01 fora do código', unknown('linha 40P01')],
    ['erro comum', new Error('40P01')],
    ['valor que não é erro', '40P01'],
    ['indefinido', undefined],
  ])('%s → não é conflito', (_caso, error) => {
    expect(isTransactionConflict(error)).toBe(false);
  });
});
