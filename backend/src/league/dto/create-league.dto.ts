import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateLeagueDto {
  @IsString()
  @IsNotEmpty()
  nome!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsString()
  @IsOptional()
  logo?: string;

  @IsInt()
  sportId!: number;

  @IsInt()
  countryId!: number;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
