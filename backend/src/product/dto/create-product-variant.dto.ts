import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

import {
  ProductVariantModel,
  ProductAvailability,
  SleeveType,
} from '@prisma/client';

export class CreateProductVariantDto {
  @IsString()
  nome!: string;

  @IsString()
  @IsNotEmpty()
  sku!: string;

  @IsEnum(ProductVariantModel)
  modelo!: ProductVariantModel;

  @IsOptional()
  @IsString()
  descricao?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  preco?: number;

  @IsOptional()
  @IsEnum(SleeveType)
  manga?: SleeveType;

  @IsOptional()
  @IsEnum(ProductAvailability)
  disponibilidade?: ProductAvailability;

  @IsOptional()
  @IsInt()
  @Min(1)
  // Prazo da encomenda (dias); null remove (se nenhum tamanho aceitar encomenda)
  prazoDias?: number | null;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  ordem?: number;
}
