import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Quantidade máxima por item (mesmo limite usado na página de produto). */
export const MAX_CART_ITEM_QUANTITY = 99;

/** Limites de nome/número na camisa (mesmos da página de produto). */
export const MAX_SHIRT_NAME_LENGTH = 20;
export const SHIRT_NUMBER_PATTERN = /^\d{1,2}$/;

// Texto opcional: remove espaços e trata vazio como ausente
export const trimToNull = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();

  return trimmed === '' ? null : trimmed;
};

export class AddCartItemDto {
  @IsInt()
  @Min(1)
  productId!: number;

  @IsInt()
  @Min(1)
  variantId!: number;

  /** Id de ProductVariantSize (não é o Size.id). */
  @IsInt()
  @Min(1)
  productSizeId!: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'A quantidade deve ser no mínimo 1.' })
  @Max(MAX_CART_ITEM_QUANTITY, {
    message: `A quantidade deve ser no máximo ${MAX_CART_ITEM_QUANTITY}.`,
  })
  quantidade?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  patchId?: number | null;

  @IsOptional()
  @IsBoolean()
  personalizacao?: boolean;

  /** Nome na camisa (só com personalização). */
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(MAX_SHIRT_NAME_LENGTH, {
    message: `O nome na camisa deve ter no máximo ${MAX_SHIRT_NAME_LENGTH} caracteres.`,
  })
  patchNome?: string | null;

  /** Número na camisa (só com personalização). */
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @Matches(SHIRT_NUMBER_PATTERN, {
    message: 'O número na camisa deve ter 1 ou 2 dígitos.',
  })
  patchNumero?: string | null;
}
