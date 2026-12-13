import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  token!: string;

  @IsString()
  @MinLength(6, {
    message: 'A senha deve possuir no mínimo 6 caracteres.',
  })
  password!: string;
}
