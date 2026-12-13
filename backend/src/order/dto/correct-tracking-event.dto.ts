import { Transform } from 'class-transformer';
import { IsDefined, IsString, MaxLength, ValidateIf } from 'class-validator';

import { trimToNull } from '../../address/validators/address.validators';

/**
 * Correção da observação do ÚLTIMO evento (somente ADMIN). O campo é
 * obrigatório; null (ou texto vazio) remove a observação.
 */
export class CorrectTrackingEventDto {
  @Transform(trimToNull)
  @ValidateIf((dto: CorrectTrackingEventDto) => dto.observacao !== null)
  @IsDefined({ message: 'Informe a observação (ou null para removê-la).' })
  @IsString()
  @MaxLength(500, {
    message: 'A observação deve ter no máximo 500 caracteres.',
  })
  observacao!: string | null;
}
