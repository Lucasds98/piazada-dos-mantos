import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

import { digitsOnly } from '../../address/validators/address.validators';

/**
 * Cotação de frete: só o CEP de destino. Subtotal e frete NUNCA vêm do
 * cliente (forbidNonWhitelisted rejeita campos extras).
 */
export class QuoteShippingDto {
  // Mesma normalização/regra de CEP do endereço
  @Transform(digitsOnly)
  @IsString({ message: 'Informe o CEP.' })
  @Matches(/^\d{8}$/, { message: 'CEP inválido. Informe 8 dígitos.' })
  cep!: string;
}
