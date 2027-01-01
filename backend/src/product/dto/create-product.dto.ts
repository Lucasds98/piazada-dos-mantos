import { ProductType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @MaxLength(255)
  nome!: string;

  @IsString()
  @MaxLength(255)
  slug!: string;

  @IsOptional()
  @IsString()
  descricao?: string;

  @IsOptional()
  @IsString()
  descricaoCurta?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  // Sem espaços nas pontas: "24-25-01 " não pode burlar a unicidade por time
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  folder!: string;

  // Define a grade de tamanhos (KIT_INFANTIL → infantil); null = sem tipo
  @IsOptional()
  @IsEnum(ProductType)
  tipo?: ProductType | null;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @IsOptional()
  @IsBoolean()
  destaque?: boolean;

  @IsOptional()
  @IsBoolean()
  lancamento?: boolean;

  @IsOptional()
  @IsString()
  metaTitle?: string;

  @IsOptional()
  @IsString()
  metaDescription?: string;

  @IsOptional()
  @IsString()
  searchKeywords?: string;

  @IsInt()
  brandId!: number;

  @IsInt()
  categoryId!: number;

  @IsInt()
  teamId!: number;

  @IsOptional()
  @IsInt()
  seasonId?: number;

  @IsOptional()
  @IsInt()
  competitionId?: number;

  @IsOptional()
  @IsInt()
  supplierId?: number;
}
