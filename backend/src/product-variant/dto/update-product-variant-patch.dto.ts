import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateProductVariantPatchDto {
  @IsString()
  @IsOptional()
  nome?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  preco?: number;

  @IsBoolean()
  @IsOptional()
  ativo?: boolean;
}
