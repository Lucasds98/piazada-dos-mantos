import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

import { digitsOnly } from '../../address/validators/address.validators';

/**
 * Cotação de frete: o CEP de destino e, no checkout, o endereço cadastrado
 * (rota até o endereço completo). Só com o CEP (carrinho) a resposta é a
 * cobertura, sem valor de frete. Subtotal e frete NUNCA vêm do
 * cliente (forbidNonWhitelisted rejeita campos extras).
 */
export class QuoteShippingDto {
  // Mesma normalização/regra de CEP do endereço
  @Transform(digitsOnly)
  @IsString({ message: 'Informe o CEP.' })
  @Matches(/^\d{8}$/, { message: 'CEP inválido. Informe 8 dígitos.' })
  cep!: string;

  @IsOptional()
  @IsInt({ message: 'Endereço de entrega inválido.' })
  @Min(1, { message: 'Endereço de entrega inválido.' })
  enderecoId?: number;
}
