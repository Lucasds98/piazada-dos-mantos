import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1';

/** Filtros da listagem consolidada de estoque. */
export class FindStockQuery {
  // Produto, variante ou SKU (do tamanho ou da variante)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  busca?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sizeId?: number;

  // Tamanhos que aceitam (true) ou não (false) encomenda
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  aceitaEncomenda?: boolean;

  // Só tamanhos com disponível = 0
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  semDisponivel?: boolean;

  // "Disponível baixo": disponível entre 1 e este valor
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  disponivelAte?: number;
}

/** Paginação simples do histórico. */
export class FindStockMovementsQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
