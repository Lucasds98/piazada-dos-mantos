import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMethod } from '@prisma/client';

import { trimToNull } from '../../address/validators/address.validators';
import { ONLINE_PAYMENT_METHODS } from '../../payment/services/create-checkout.service';

/** Conversão para sob encomenda que o cliente revisou e confirmou. */
export class ConversaoConfirmadaDto {
  @IsInt()
  @Min(1)
  itemId!: number;

  @IsInt()
  @Min(1)
  quantidadeEncomenda!: number;
}

/**
 * Confirmação do pedido. Itens, preços, frete, desconto e total NUNCA vêm
 * do cliente: saem do carrinho do usuário e são recalculados no servidor.
 */
export class CreateOrderDto {
  @IsInt({ message: 'Informe o endereço de entrega.' })
  @Min(1)
  enderecoId!: number;

  // Checkout Integrado InfinitePay: somente Pix e cartão de crédito
  @IsIn(ONLINE_PAYMENT_METHODS, { message: 'Forma de pagamento inválida.' })
  metodoPagamento!: PaymentMethod;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(500, {
    message: 'A observação deve ter no máximo 500 caracteres.',
  })
  observacao?: string | null;

  // Trava de confirmação: o total que o cliente revisou. NÃO entra em nenhum
  // cálculo; se o total recalculado for outro, o pedido não é criado (409).
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'Total esperado inválido.' },
  )
  @Min(0, { message: 'Total esperado inválido.' })
  totalEsperado?: number;

  // Trava de confirmação (409 MODO_ALTERADO): unidades de linhas pronta
  // entrega que o cliente aceitou receber sob encomenda porque o estoque
  // acabou. Só vale se for exatamente a conversão necessária no momento.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ConversaoConfirmadaDto)
  conversoesConfirmadas?: ConversaoConfirmadaDto[];
}
