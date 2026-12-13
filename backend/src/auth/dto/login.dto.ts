import { IsEmail, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail(
    {},
    {
      message: 'Informe um e-mail válido.',
    },
  )
  email!: string;

  @MinLength(6, {
    message: 'A senha deve possuir pelo menos 6 caracteres.',
  })
  senha!: string;
}
