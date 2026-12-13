import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateTeamDto {
  @IsString()
  @IsNotEmpty()
  nome!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsString()
  logo?: string;

  @IsInt()
  leagueId!: number;

  @IsInt()
  countryId!: number;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
