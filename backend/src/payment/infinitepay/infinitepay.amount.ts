import {
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { InfinitePayItem } from './infinitepay.client';

/** Valor mínimo de uma cobrança na InfinitePay (documentação): R$ 1,00. */
export const INFINITEPAY_MIN_AMOUNT_CENTS = 100;

const DESCRIPTION_MAX_LENGTH = 120;

/** Decimal (reais) → centavos inteiros, sem arredondamento silencioso. */
export function toCents(value: Prisma.Decimal | number | string) {
  const cents = new Prisma.Decimal(value).mul(100);

  if (!cents.isInteger()) {
    throw new InternalServerErrorException('Valor monetário inválido.');
  }

  return cents.toNumber();
}

type OrderForCharge = {
  codigo: string;
  frete: Prisma.Decimal;
  desconto: Prisma.Decimal;
  total: Prisma.Decimal;
  itens: {
    nomeProduto: string;
    variante: string;
    tamanho: string;
    quantidade: number;
    precoUnitario: Prisma.Decimal;
  }[];
};

/**
 * Itens da cobrança a partir do snapshot gravado no pedido (nunca do
 * frontend). O frete entra como item. A soma precisa bater com o total do
 * pedido; senão nenhuma cobrança é gerada.
 */
export function buildChargeItems(order: OrderForCharge): InfinitePayItem[] {
  // A API não aceita item negativo: desconto (ainda não usado) bloqueia
  if (toCents(order.desconto) !== 0) {
    throw new ConflictException(
      'Pedido com desconto não pode ser pago online nesta versão.',
    );
  }

  const items: InfinitePayItem[] = order.itens.map((item) => ({
    quantity: item.quantidade,
    price: toCents(item.precoUnitario),
    description:
      `${item.nomeProduto} — ${item.variante} — Tam. ${item.tamanho}`.slice(
        0,
        DESCRIPTION_MAX_LENGTH,
      ),
  }));

  const frete = toCents(order.frete);

  if (frete > 0) {
    items.push({ quantity: 1, price: frete, description: 'Frete' });
  }

  const total = toCents(order.total);
  const sum = items.reduce((acc, item) => acc + item.price * item.quantity, 0);

  if (sum !== total) {
    throw new InternalServerErrorException(
      `Itens da cobrança não conferem com o total do pedido ${order.codigo}.`,
    );
  }

  if (total < INFINITEPAY_MIN_AMOUNT_CENTS) {
    throw new ConflictException(
      'O valor mínimo para pagamento online é R$ 1,00.',
    );
  }

  const invalid = items.some(
    (item) =>
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      !Number.isInteger(item.price) ||
      item.price < 1,
  );

  if (invalid) {
    throw new InternalServerErrorException(
      `Item inválido na cobrança do pedido ${order.codigo}.`,
    );
  }

  return items;
}
