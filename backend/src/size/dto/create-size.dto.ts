import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateSizeDto {
  @IsString()
  nome!: string;

  @IsString()
  slug!: string;

  @IsString()
  codigoFornecedor!: string;

  @IsInt()
  @Min(0)
  ordem!: number;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
