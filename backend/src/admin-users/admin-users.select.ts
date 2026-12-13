import { Prisma } from '@prisma/client';

/**
 * Campos de usuário visíveis no admin. Nunca inclui senha (hash) nem os
 * campos de recuperação de senha (token/expiração).
 */
export const ADMIN_USER_SELECT = {
  id: true,
  nome: true,
  email: true,
  telefone: true,
  cpf: true,
  perfil: true,
  provider: true,
  ativo: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UsuarioSelect;

/** Linha da listagem: dados acima + quantidade de pedidos. */
export const ADMIN_USER_LIST_SELECT = {
  ...ADMIN_USER_SELECT,
  _count: {
    select: {
      pedidos: true,
    },
  },
} satisfies Prisma.UsuarioSelect;

export type AdminUserListRow = Prisma.UsuarioGetPayload<{
  select: typeof ADMIN_USER_LIST_SELECT;
}>;
