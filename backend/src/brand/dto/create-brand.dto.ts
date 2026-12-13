import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateBrandDto {
  @IsString()
  @IsNotEmpty()
  nome!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsString()
  logo?: string;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
