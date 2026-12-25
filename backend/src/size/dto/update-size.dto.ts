import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
} from 'class-validator';

/**
 * Edição parcial. Diferente do PartialType (que usa IsOptional e aceita
 * null), nome, slug, ordem e ativo só são validados quando vêm no corpo,
 * e null é recusado (400): as colunas não são anuláveis e o Prisma
 * responderia 500.
 */
export class UpdateSizeDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  nome?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  slug?: string;

  // Opcional e anulável: null (ou vazio) apaga o código
  @IsOptional()
  @IsString()
  codigoFornecedor?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  ordem?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  ativo?: boolean;
}
