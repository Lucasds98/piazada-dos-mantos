import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

/** Tempo máximo da consulta ao banco (o health check não pode travar). */
export const HEALTH_DB_TIMEOUT_MS = 3000;

export type HealthStatus = {
  status: 'ok' | 'error';
  database: 'ok' | 'indisponivel';
};

/**
 * Disponibilidade da API e do PostgreSQL (SELECT 1). A resposta nunca traz
 * detalhes internos; o motivo da falha fica só no log do servidor, sem a
 * mensagem do driver (que pode citar host e usuário do banco).
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthStatus> {
    let timer: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('timeout')),
            HEALTH_DB_TIMEOUT_MS,
          );
        }),
      ]);

      return { status: 'ok', database: 'ok' };
    } catch (error) {
      const motivo =
        (error as Error)?.message === 'timeout'
          ? `sem resposta em ${HEALTH_DB_TIMEOUT_MS} ms`
          : ((error as { code?: string })?.code ??
            (error as Error)?.name ??
            'erro');

      this.logger.warn(`Health check: PostgreSQL indisponível (${motivo}).`);

      return { status: 'error', database: 'indisponivel' };
    } finally {
      clearTimeout(timer);
    }
  }
}
