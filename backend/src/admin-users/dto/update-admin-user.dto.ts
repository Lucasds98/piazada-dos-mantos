import { IsISO8601, IsNotEmpty } from 'class-validator';

import { UpdateProfileDto } from '../../users/dto/update-profile.dto';

/**
 * Edição dos dados pessoais de um usuário pelo ADMIN: os mesmos campos (e
 * regras) do Minha Conta — nome, telefone e CPF. Perfil, e-mail, senha,
 * situação e provider não fazem parte do DTO (whitelist → 400).
 *
 * `updatedAt` é a versão que o admin abriu: se o usuário foi alterado
 * depois disso, a edição é recusada com 409 (sem sobrescrever).
 */
export class UpdateAdminUserDto extends UpdateProfileDto {
  @IsNotEmpty({ message: 'Informe a versão dos dados (updatedAt).' })
  @IsISO8601(
    { strict: true },
    { message: 'Versão dos dados (updatedAt) inválida.' },
  )
  updatedAt: string;
}
