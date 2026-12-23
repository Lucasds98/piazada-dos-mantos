import { CanActivate, ForbiddenException, Injectable } from '@nestjs/common';

/** Variável de ambiente que reativa o cadastro público de clientes. */
export const CADASTRO_PUBLICO_ENV = 'CADASTRO_PUBLICO_ATIVO';

export const CADASTRO_DESATIVADO =
  'O cadastro de novos clientes está temporariamente desativado.';

/** Cadastro público ligado somente com CADASTRO_PUBLICO_ATIVO=true. */
export function cadastroPublicoAtivo(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env[CADASTRO_PUBLICO_ENV]?.trim().toLowerCase() === 'true';
}

/**
 * Cadastro público de clientes (POST /auth/register) desativado por padrão
 * durante a implantação. Guards rodam antes do ValidationPipe e do service:
 * a tentativa recebe 403 sem validar o corpo, consultar o banco nem criar
 * usuário. Login, recuperação de senha e rotas do painel não passam por aqui.
 */
@Injectable()
export class PublicRegistrationGuard implements CanActivate {
  canActivate(): boolean {
    if (!cadastroPublicoAtivo()) {
      throw new ForbiddenException(CADASTRO_DESATIVADO);
    }

    return true;
  }
}
