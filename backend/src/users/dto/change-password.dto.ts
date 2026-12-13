import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

import {
  SENHA_MIN_LENGTH,
  SENHA_MIN_LENGTH_MESSAGE,
  SENHA_PATTERN,
  SENHA_PATTERN_MESSAGE,
} from '../../auth/dto/register.dto';

/** Troca de senha do usuário autenticado (mesma regra do cadastro). */
export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe a senha atual.' })
  senhaAtual!: string;

  @IsString()
  @MinLength(SENHA_MIN_LENGTH, { message: SENHA_MIN_LENGTH_MESSAGE })
  @Matches(SENHA_PATTERN, { message: SENHA_PATTERN_MESSAGE })
  novaSenha!: string;

  @IsString()
  @IsNotEmpty({ message: 'Confirme a nova senha.' })
  confirmacaoSenha!: string;
}
