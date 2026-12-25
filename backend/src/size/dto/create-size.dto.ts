import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateSizeDto {
  @IsString()
  nome!: string;

  @IsString()
  slug!: string;

  // Opcional (coluna anulável): ausente, null ou vazio → gravado como null
  @IsOptional()
  @IsString()
  codigoFornecedor?: string | null;

  @IsInt()
  @Min(0)
  ordem!: number;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
