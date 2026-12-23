import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { OrderStatus, TrackingEvent } from '@prisma/client';

import { trimToNull } from '../../address/validators/address.validators';

export const MAX_ORDERS_PER_PAGE = 100;

const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1';
export const DEFAULT_ORDERS_PER_PAGE = 20;

/**
 * Filtros e paginação de GET /orders. O dono NUNCA vem daqui: o escopo
 * (cliente → só os próprios pedidos; ADMIN → todos) sai do token.
 * Sem `pagina`/`porPagina`, a lista vem completa (comportamento anterior).
 */
export class ListOrdersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Página inválida.' })
  @Min(1, { message: 'Página inválida.' })
  pagina?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Quantidade por página inválida.' })
  @Min(1, { message: 'Quantidade por página inválida.' })
  @Max(MAX_ORDERS_PER_PAGE, {
    message: `No máximo ${MAX_ORDERS_PER_PAGE} pedidos por página.`,
  })
  porPagina?: number;

  @IsOptional()
  @IsEnum(OrderStatus, { message: 'Status inválido.' })
  status?: OrderStatus;

  /** Etapa ATUAL do acompanhamento Piazada (a mais avançada registrada). */
  @IsOptional()
  @IsEnum(TrackingEvent, { message: 'Etapa inválida.' })
  etapa?: TrackingEvent;

  /** Código do pedido, código de acompanhamento, nome ou e-mail do cliente. */
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, { message: 'A busca deve ter no máximo 100 caracteres.' })
  busca?: string | null;

  /**
   * Só pedidos cujo pagamento exige tratamento manual (pago em pedido
   * cancelado, valor divergente, pagamento em dobro...). Vale só para o
   * ADMIN; para o cliente é ignorado.
   */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  atencaoPagamento?: boolean;
}
