import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { StockMovementType } from '@prisma/client';

import { trimToNull } from '../../address/validators/address.validators';
import type { ManualStockMovementType } from '../services/stock-movement.service';

const MANUAL_TYPES: ManualStockMovementType[] = [
  StockMovementType.ENTRY,
  StockMovementType.EXIT,
  StockMovementType.ADJUSTMENT,
];

/**
 * Movimentação manual (somente ADMIN).
 * ENTRY/EXIT: quanto entra/sai. ADJUSTMENT: novo total absoluto.
 */
export class CreateStockMovementDto {
  @IsIn(MANUAL_TYPES, {
    message: 'Tipo inválido. Use ENTRY, EXIT ou ADJUSTMENT.',
  })
  tipo!: ManualStockMovementType;

  @IsInt({ message: 'A quantidade deve ser um número inteiro.' })
  @Min(0, { message: 'A quantidade não pode ser negativa.' })
  @Max(100000, { message: 'A quantidade deve ser no máximo 100000.' })
  quantidade!: number;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500, {
    message: 'A observação deve ter no máximo 500 caracteres.',
  })
  observacao?: string | null;
}
