import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { TrackingEvent } from '@prisma/client';

import { trimToNull } from '../../address/validators/address.validators';

/** Nova etapa do acompanhamento (somente ADMIN). */
export class RegisterTrackingEventDto {
  @IsEnum(TrackingEvent, { message: 'Etapa de acompanhamento inválida.' })
  evento!: TrackingEvent;

  // Exibida ao cliente exatamente como informada
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500, {
    message: 'A observação deve ter no máximo 500 caracteres.',
  })
  observacao?: string | null;
}
