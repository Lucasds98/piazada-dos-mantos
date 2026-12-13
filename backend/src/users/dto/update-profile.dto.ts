import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Validate,
  ValidateIf,
} from 'class-validator';

import {
  digitsOnly,
  IsCpfConstraint,
  trim,
} from '../../address/validators/address.validators';

/**
 * Dados pessoais editáveis pelo próprio cliente (Minha Conta).
 * E-mail, perfil, provider e senha NÃO fazem parte deste DTO: com o
 * ValidationPipe global (whitelist + forbidNonWhitelisted), enviá-los
 * resulta em 400. CPF e telefone seguem as mesmas regras do endereço.
 */
export class UpdateProfileDto {
  // Ausente = mantém; null/vazio é recusado (o nome é obrigatório)
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString({ message: 'Informe o nome.' })
  @IsNotEmpty({ message: 'Informe o nome.' })
  @MaxLength(120, { message: 'O nome deve ter no máximo 120 caracteres.' })
  nome?: string;

  // Vazio vira null (remove o telefone)
  @IsOptional()
  @Transform(digitsOnly)
  @IsString()
  @Matches(/^\d{10,11}$/, {
    message: 'Telefone inválido. Informe DDD + número.',
  })
  telefone?: string | null;

  // Vazio vira null (remove o CPF)
  @IsOptional()
  @Transform(digitsOnly)
  @IsString()
  @Validate(IsCpfConstraint)
  cpf?: string | null;
}
