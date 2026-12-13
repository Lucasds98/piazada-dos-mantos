import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

import { trimToNull } from '../../address/validators/address.validators';

/**
 * Rastreio da transportadora (somente ADMIN). Campo ausente = mantém;
 * null (ou texto vazio) = remove. Separado do acompanhamento Piazada.
 */
export class UpdateCarrierTrackingDto {
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, {
    message: 'A transportadora deve ter no máximo 100 caracteres.',
  })
  transportadora?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, {
    message: 'O código de rastreio deve ter no máximo 100 caracteres.',
  })
  codigoRastreio?: string | null;

  // Data (AAAA-MM-DD), sem horário
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Previsão de entrega inválida. Use o formato AAAA-MM-DD.',
  })
  previsaoEntrega?: string | null;
}
