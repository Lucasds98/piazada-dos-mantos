import { Usuario } from '@prisma/client';

/**
 * Usuário como pode sair em respostas da API (cadastro, login, /auth/me):
 * sem o hash da senha, sem a versão das sessões e sem os dados da
 * recuperação de senha.
 */
export type UsuarioPublico = Omit<
  Usuario,
  'senha' | 'tokenVersion' | 'resetPasswordToken' | 'resetPasswordExpires'
>;

export function toUsuarioPublico(usuario: Usuario): UsuarioPublico {
  const {
    /* eslint-disable @typescript-eslint/no-unused-vars */
    senha,
    tokenVersion,
    resetPasswordToken,
    resetPasswordExpires,
    /* eslint-enable @typescript-eslint/no-unused-vars */
    ...publico
  } = usuario;

  return publico;
}
