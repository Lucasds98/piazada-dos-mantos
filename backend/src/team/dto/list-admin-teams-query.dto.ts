import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import { trimToNull } from '../../address/validators/address.validators';

export const ADMIN_TEAMS_LIMITS = [10, 20, 50] as const;
export const ADMIN_TEAMS_DEFAULT_LIMIT = 10;

/** Busca, filtros e paginação da listagem de times (admin). */
export class ListAdminTeamsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Página inválida.' })
  @Min(1, { message: 'Página inválida.' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsIn(ADMIN_TEAMS_LIMITS, {
    message: 'Quantidade por página inválida (10, 20 ou 50).',
  })
  limit: number = ADMIN_TEAMS_DEFAULT_LIMIT;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, { message: 'A busca deve ter no máximo 100 caracteres.' })
  search?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'País inválido.' })
  @Min(1, { message: 'País inválido.' })
  countryId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Esporte inválido.' })
  @Min(1, { message: 'Esporte inválido.' })
  sportId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Liga inválida.' })
  @Min(1, { message: 'Liga inválida.' })
  leagueId?: number;
}
