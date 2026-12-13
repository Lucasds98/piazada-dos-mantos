import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { OrderStatus } from '@prisma/client';

import { trimToNull } from '../../address/validators/address.validators';

/** Novo status interno do pedido (somente ADMIN). */
export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus, { message: 'Status inválido.' })
  status!: OrderStatus;

  // Registrada no histórico interno (OrderHistory)
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500, {
    message: 'A observação deve ter no máximo 500 caracteres.',
  })
  observacao?: string | null;
}
