import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateProductVariantSizeDto {
  @IsInt()
  @Min(1)
  sizeId!: number;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  quantidade?: number;

  // Fornecedor aceita encomenda deste tamanho (padrão: não)
  @IsOptional()
  @IsBoolean()
  aceitaEncomenda?: boolean;
}
