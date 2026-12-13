import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateProductVariantPatchDto {
  @IsString()
  nome!: string;

  @IsNumber()
  @Min(0)
  preco!: number;

  @IsBoolean()
  @IsOptional()
  ativo?: boolean;
}
