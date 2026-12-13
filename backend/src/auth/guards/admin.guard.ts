import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import { PerfilUsuario } from '@prisma/client';

/**
 * Exige perfil ADMIN. Deve ser usado depois do JwtAuthGuard, que autentica
 * e coloca em request.user o usuário carregado do banco pelo JwtStrategy:
 *
 *   @UseGuards(JwtAuthGuard, AdminGuard)
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: { perfil?: PerfilUsuario } }>();

    if (request.user?.perfil !== PerfilUsuario.ADMIN) {
      throw new ForbiddenException('Acesso restrito a administradores.');
    }

    return true;
  }
}
