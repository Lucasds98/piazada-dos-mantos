import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { UsersService } from '../users/users.service';
import { JwtPayload } from './auth-token.service';
import { toUsuarioPublico } from './usuario-publico';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly usersService: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET!,
    });
  }

  /**
   * Token válido somente se o usuário existe, está ativo e a versão do token
   * ("tv") é a atual: logout e troca/recuperação de senha incrementam
   * tokenVersion. Token sem "tv" (emitido antes desta regra) é recusado.
   * Retornar null resulta em 401.
   */
  async validate(payload: Partial<JwtPayload>) {
    if (!Number.isInteger(payload.sub) || !Number.isInteger(payload.tv)) {
      return null;
    }

    const usuario = await this.usersService.findById(payload.sub!);

    if (!usuario || !usuario.ativo || usuario.tokenVersion !== payload.tv) {
      return null;
    }

    // req.user (e a resposta de /auth/me) sem campos internos
    return toUsuarioPublico(usuario);
  }
}
