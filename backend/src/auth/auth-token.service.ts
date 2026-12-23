import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Usuario } from '@prisma/client';

/** Conteúdo do JWT de acesso. "tv" = Usuario.tokenVersion na emissão. */
export type JwtPayload = {
  sub: number;
  email: string;
  perfil: Usuario['perfil'];
  tv: number;
};

/**
 * Emite o JWT de acesso. Único ponto de montagem do payload: usado no login
 * (AuthService) e na troca de senha (UsersService), que devolve um token novo
 * para manter a sessão atual depois de invalidar as demais.
 */
@Injectable()
export class AuthTokenService {
  constructor(private readonly jwtService: JwtService) {}

  sign(
    usuario: Pick<Usuario, 'id' | 'email' | 'perfil' | 'tokenVersion'>,
  ): Promise<string> {
    const payload: JwtPayload = {
      sub: usuario.id,
      email: usuario.email,
      perfil: usuario.perfil,
      tv: usuario.tokenVersion,
    };

    return this.jwtService.signAsync(payload);
  }
}
