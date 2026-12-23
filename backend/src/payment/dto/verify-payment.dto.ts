import { IsOptional, IsString, Matches } from 'class-validator';

const IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;
const MESSAGE = 'Dados de retorno do pagamento inválidos.';

/**
 * Parâmetros que a InfinitePay acrescenta ao redirect_url. Servem apenas
 * para consultar o payment_check: nunca confirmam o pagamento sozinhos.
 */
export class VerifyPaymentDto {
  @IsOptional()
  @IsString()
  @Matches(IDENTIFIER, { message: MESSAGE })
  order_nsu?: string;

  @IsString({ message: MESSAGE })
  @Matches(IDENTIFIER, { message: MESSAGE })
  transaction_nsu!: string;

  @IsString({ message: MESSAGE })
  @Matches(IDENTIFIER, { message: MESSAGE })
  slug!: string;
}
