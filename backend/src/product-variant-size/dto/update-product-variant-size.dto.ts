import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateProductVariantSizeDto {
  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  quantidade?: number;

  @IsOptional()
  @IsBoolean()
  aceitaEncomenda?: boolean;
}
