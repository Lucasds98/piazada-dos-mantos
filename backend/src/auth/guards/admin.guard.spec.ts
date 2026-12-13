import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PerfilUsuario } from '@prisma/client';

import { AdminGuard } from './admin.guard';

function contextWithUser(user?: { perfil?: string }): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('permite perfil ADMIN', () => {
    expect(
      guard.canActivate(contextWithUser({ perfil: PerfilUsuario.ADMIN })),
    ).toBe(true);
  });

  it('nega perfil CUSTOMER com 403', () => {
    expect(() =>
      guard.canActivate(contextWithUser({ perfil: PerfilUsuario.CUSTOMER })),
    ).toThrow(ForbiddenException);
  });

  it('nega requisição sem usuário com 403', () => {
    expect(() => guard.canActivate(contextWithUser(undefined))).toThrow(
      ForbiddenException,
    );
  });
});
