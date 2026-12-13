import { IsBoolean, IsOptional, IsNotEmpty, IsString } from 'class-validator';

export class CreateSportDto {
  @IsString()
  @IsNotEmpty()
  nome!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
