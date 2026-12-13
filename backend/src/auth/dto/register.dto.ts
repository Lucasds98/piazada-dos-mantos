import { IsEmail, IsNotEmpty, Matches, MinLength } from 'class-validator';

/** Regra de senha do cadastro (reutilizada na troca de senha). */
export const SENHA_MIN_LENGTH = 8;
export const SENHA_MIN_LENGTH_MESSAGE =
  'A senha deve possuir pelo menos 8 caracteres.';
export const SENHA_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/;
export const SENHA_PATTERN_MESSAGE =
  'A senha deve conter pelo menos uma letra maiúscula, uma letra minúscula, um número e um caractere especial.';

export class RegisterDto {
  @IsNotEmpty({
    message: 'O nome é obrigatório.',
  })
  nome!: string;

  @IsEmail(
    {},
    {
      message: 'Informe um e-mail válido.',
    },
  )
  email!: string;

  @MinLength(SENHA_MIN_LENGTH, {
    message: SENHA_MIN_LENGTH_MESSAGE,
  })
  @Matches(SENHA_PATTERN, {
    message: SENHA_PATTERN_MESSAGE,
  })
  senha!: string;
}
