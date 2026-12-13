import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Validate,
} from 'class-validator';

import {
  IsCpfConstraint,
  UFS,
  digitsOnly,
  toUpperTrim,
  trim,
  trimToNull,
} from '../validators/address.validators';

/**
 * Endereço do usuário autenticado. O usuário vem do token; cepFormatado é
 * gerado no servidor. Limites de tamanho só evitam textos abusivos.
 */
export class CreateAddressDto {
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(50, { message: 'O apelido deve ter no máximo 50 caracteres.' })
  apelido?: string | null;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o destinatário.' })
  @MaxLength(120, {
    message: 'O destinatário deve ter no máximo 120 caracteres.',
  })
  destinatario!: string;

  @IsOptional()
  @Transform(digitsOnly)
  @IsString()
  @Validate(IsCpfConstraint)
  cpf?: string | null;

  @IsOptional()
  @Transform(digitsOnly)
  @IsString()
  @Matches(/^\d{10,11}$/, {
    message: 'Telefone inválido. Informe DDD + número.',
  })
  telefone?: string | null;

  @Transform(digitsOnly)
  @IsString({ message: 'Informe o CEP.' })
  @Matches(/^\d{8}$/, { message: 'CEP inválido. Informe 8 dígitos.' })
  cep!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o endereço (rua/avenida).' })
  @MaxLength(200, { message: 'O endereço deve ter no máximo 200 caracteres.' })
  endereco!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o número (ou "S/N").' })
  @MaxLength(20, { message: 'O número deve ter no máximo 20 caracteres.' })
  numero!: string;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, {
    message: 'O complemento deve ter no máximo 100 caracteres.',
  })
  complemento?: string | null;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o bairro.' })
  @MaxLength(100, { message: 'O bairro deve ter no máximo 100 caracteres.' })
  bairro!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe a cidade.' })
  @MaxLength(100, { message: 'A cidade deve ter no máximo 100 caracteres.' })
  cidade!: string;

  @Transform(toUpperTrim)
  @IsIn(UFS, { message: 'Estado inválido. Use a sigla da UF (ex.: SP).' })
  estado!: string;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60, { message: 'O país deve ter no máximo 60 caracteres.' })
  pais?: string | null;

  @IsOptional()
  @IsBoolean()
  principal?: boolean;
}
