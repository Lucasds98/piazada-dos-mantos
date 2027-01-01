import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

export class SizeGradeItemDto {
  // Ausente = tamanho novo
  @IsOptional()
  @IsInt()
  id?: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome de todos os tamanhos.' })
  @MaxLength(30)
  nome!: string;

  // null ou vazio = sem código
  @IsOptional()
  @IsString()
  @MaxLength(50)
  codigoFornecedor?: string | null;

  @IsBoolean()
  ativo!: boolean;

  // Cobra adicional de preço
  @IsBoolean()
  especial!: boolean;

  // Valor próprio do adicional; null = valor padrão das configurações
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999.99)
  adicional?: number | null;
}

/** Grade inteira, na ordem de exibição. */
export class UpdateSizeGradeDto {
  // Versão que o admin abriu (GET /sizes/grades)
  @IsString()
  @IsNotEmpty()
  versao!: string;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SizeGradeItemDto)
  tamanhos!: SizeGradeItemDto[];

  // Remoção sempre explícita: esquecer um tamanho na lista não o apaga
  @IsArray()
  @IsInt({ each: true })
  removidos!: number[];
}
