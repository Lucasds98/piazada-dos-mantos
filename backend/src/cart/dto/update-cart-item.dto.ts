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

import {
  MAX_CART_ITEM_QUANTITY,
  MAX_SHIRT_NAME_LENGTH,
  SHIRT_NUMBER_PATTERN,
  trimToNull,
} from './add-cart-item.dto';

/**
 * Alteração de um item do carrinho. Campos ausentes mantêm o valor atual;
 * patchId/patchNome/patchNumero = null removem a opção.
 * Produto, variante e tamanho não mudam (para isso, remova e adicione).
 */
export class UpdateCartItemDto {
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

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(MAX_SHIRT_NAME_LENGTH, {
    message: `O nome na camisa deve ter no máximo ${MAX_SHIRT_NAME_LENGTH} caracteres.`,
  })
  patchNome?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @Matches(SHIRT_NUMBER_PATTERN, {
    message: 'O número na camisa deve ter 1 ou 2 dígitos.',
  })
  patchNumero?: string | null;
}
