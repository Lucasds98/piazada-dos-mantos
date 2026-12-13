import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCountryDto {
  @IsString()
  @MaxLength(100)
  nome!: string;

  @IsString()
  @MaxLength(100)
  slug!: string;

  @IsString()
  @MaxLength(10)
  codigo!: string;

  @IsOptional()
  @IsString()
  bandeira?: string;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
