import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { digitsOnly, trim } from '../../address/validators/address.validators';
import { LIMITE_ENTREGA_KM } from '../../shipping/shipping.rules';

// Ausente = mantém o valor atual; null/vazio é recusado (nunca vira 0)
const presente = (_: object, value: unknown) => value !== undefined;

const MAX_MONEY = 99999.99;
const MAX_KM = 500;

const money = (campo: string) =>
  applyDecorators(
    ValidateIf(presente),
    IsNumber(
      { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
      {
        message: `${campo}: informe um valor em reais com até 2 casas decimais.`,
      },
    ),
    Min(0, { message: `${campo}: o valor não pode ser negativo.` }),
    Max(MAX_MONEY, {
      message: `${campo}: o valor máximo é R$ ${MAX_MONEY.toFixed(2)}.`,
    }),
  );

const km = (campo: string, maximo = MAX_KM) =>
  applyDecorators(
    ValidateIf(presente),
    IsNumber(
      { maxDecimalPlaces: 1, allowNaN: false, allowInfinity: false },
      { message: `${campo}: informe a distância em km (até 1 casa decimal).` },
    ),
    Min(0.1, { message: `${campo}: a distância deve ser maior que zero.` }),
    Max(maximo, { message: `${campo}: a distância máxima é ${maximo} km.` }),
  );

/**
 * Alteração das configurações comerciais (somente as chaves conhecidas;
 * qualquer outra propriedade → 400 pelo ValidationPipe global).
 * `versao` é a versão que o admin abriu: se mudou, 409 sem gravar nada.
 */
export class UpdateAdminSettingsDto {
  @IsString({ message: 'Informe a versão das configurações (versao).' })
  @IsNotEmpty({ message: 'Informe a versão das configurações (versao).' })
  versao: string;

  @money('Personalização')
  personalizacaoPreco?: number;

  @money('Tamanho especial')
  tamanhoEspecialPreco?: number;

  @ValidateIf(presente)
  @IsBoolean({
    message: 'Frete grátis: informe se está ligado ou desligado.',
  })
  freteGratisAtivo?: boolean;

  @money('Frete grátis')
  freteGratisAcimaDe?: number;

  @km('Faixa 1')
  faixa1MaxKm?: number;

  @money('Faixa 1')
  faixa1Valor?: number;

  @km('Faixa 2')
  faixa2MaxKm?: number;

  @money('Faixa 2')
  faixa2Valor?: number;

  // Acima deste teto o frete é sempre a combinar
  @km('Faixa 3', LIMITE_ENTREGA_KM)
  faixa3MaxKm?: number;

  @money('Faixa 3')
  faixa3Valor?: number;

  // Aceita com máscara; grava só os dígitos
  @ValidateIf(presente)
  @Transform(digitsOnly)
  @IsString({ message: 'CEP de origem inválido. Informe 8 dígitos.' })
  @Matches(/^\d{8}$/, { message: 'CEP de origem inválido. Informe 8 dígitos.' })
  origemCep?: string;

  @ValidateIf(presente)
  @Transform(trim)
  @IsString({ message: 'Informe o endereço de origem.' })
  @IsNotEmpty({ message: 'Informe o endereço de origem.' })
  @MaxLength(200, {
    message: 'O endereço de origem deve ter no máximo 200 caracteres.',
  })
  origemEndereco?: string;

  // Gravadas separadas por vírgula: o nome não pode conter vírgula
  @ValidateIf(presente)
  @IsArray({ message: 'Informe a lista de cidades atendidas.' })
  @ArrayMinSize(1, { message: 'Informe ao menos uma cidade atendida.' })
  @ArrayMaxSize(100, { message: 'Informe no máximo 100 cidades.' })
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((cidade) => trim({ value: cidade }))
      : value,
  )
  @IsString({ each: true, message: 'Nome de cidade inválido.' })
  @MaxLength(60, {
    each: true,
    message: 'Cada cidade deve ter no máximo 60 caracteres.',
  })
  @Matches(/^\p{L}[\p{L}' .-]*$/u, {
    each: true,
    message:
      'Nome de cidade inválido: use apenas letras, espaços, hífen ou apóstrofo.',
  })
  cidadesCobertura?: string[];
}
