import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'crypto';

import { PrismaService } from '../../prisma/prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

// Sem caracteres ambíguos (0/O, 1/I)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ATTEMPTS = 5;

/**
 * Código público do pedido: PZM-AAAAMMDD-XXXX (data de Brasília + 4
 * caracteres aleatórios). Não expõe o id sequencial do pedido.
 */
@Injectable()
export class OrderCodeService {
  generate(date = new Date()): string {
    // en-CA formata como AAAA-MM-DD
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(date)
      .replace(/-/g, '');

    const suffix = Array.from(
      { length: 4 },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join('');

    return `PZM-${day}-${suffix}`;
  }

  /** Gera um código ainda não usado (tenta de novo em colisão). */
  async nextAvailable(db: Db): Promise<string> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const codigo = this.generate();

      const existing = await db.order.findUnique({
        where: {
          codigo,
        },
        select: {
          id: true,
        },
      });

      if (!existing) return codigo;
    }

    throw new ConflictException(
      'Não foi possível gerar o código do pedido. Tente novamente.',
    );
  }

  /**
   * Código de acompanhamento Piazada: PIAZADA# + 6 caracteres do mesmo
   * alfabeto. Diferente do código do pedido e do rastreio da transportadora.
   */
  generateTracking(): string {
    const suffix = Array.from(
      { length: 6 },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join('');

    return `PIAZADA#${suffix}`;
  }

  /** Código de acompanhamento ainda não usado (tenta de novo em colisão). */
  async nextAvailableTracking(db: Db): Promise<string> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const codigoAcompanhamento = this.generateTracking();

      const existing = await db.order.findUnique({
        where: {
          codigoAcompanhamento,
        },
        select: {
          id: true,
        },
      });

      if (!existing) return codigoAcompanhamento;
    }

    throw new ConflictException(
      'Não foi possível gerar o código de acompanhamento. Tente novamente.',
    );
  }
}
