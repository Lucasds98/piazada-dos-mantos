import { PerfilUsuario } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { trimToNull } from '../../address/validators/address.validators';

export const ADMIN_USERS_DEFAULT_LIMIT = 20;
export const ADMIN_USERS_MAX_LIMIT = 50;

export const SITUACOES_USUARIO = ['ativo', 'inativo'] as const;
export type SituacaoUsuario = (typeof SITUACOES_USUARIO)[number];

/** Filtros e paginação da listagem de usuários (admin). */
export class ListAdminUsersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Página inválida.' })
  @Min(1, { message: 'Página inválida.' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Quantidade por página inválida.' })
  @Min(1, { message: 'Quantidade por página inválida.' })
  @Max(ADMIN_USERS_MAX_LIMIT, {
    message: `Informe no máximo ${ADMIN_USERS_MAX_LIMIT} por página.`,
  })
  limit: number = ADMIN_USERS_DEFAULT_LIMIT;

  // Nome, e-mail ou CPF (com ou sem máscara)
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, { message: 'A busca deve ter no máximo 100 caracteres.' })
  busca?: string | null;

  @IsOptional()
  @IsEnum(PerfilUsuario, { message: 'Perfil inválido.' })
  perfil?: PerfilUsuario;

  @IsOptional()
  @IsIn(SITUACOES_USUARIO, { message: 'Situação inválida.' })
  situacao?: SituacaoUsuario;
}
