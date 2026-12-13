import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/** Unidades federativas do Brasil (Address.estado). */
export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
];

/** Texto opcional: remove espaços e trata vazio como ausente. */
export const trimToNull = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();

  return trimmed === '' ? null : trimmed;
};

/** Texto obrigatório: apenas remove espaços (o vazio é barrado no DTO). */
export const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Mantém somente dígitos (CEP, CPF, telefone); vazio vira ausente. */
export const digitsOnly = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;

  const digits = value.replace(/\D/g, '');

  return digits === '' ? null : digits;
};

export const toUpperTrim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/** Dígitos verificadores do CPF (rejeita sequências repetidas). */
export function isValidCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;

  const digit = (length: number) => {
    const sum = cpf
      .slice(0, length)
      .split('')
      .reduce(
        (total, char, index) => total + Number(char) * (length + 1 - index),
        0,
      );

    const rest = (sum * 10) % 11;

    return rest === 10 ? 0 : rest;
  };

  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

@ValidatorConstraint({ name: 'cpf', async: false })
export class IsCpfConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && isValidCpf(value);
  }

  defaultMessage(args: ValidationArguments) {
    return `${args.property === 'cpf' ? 'CPF' : args.property} inválido.`;
  }
}

/** "12345678" → "12345-678" */
export const formatCep = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;
