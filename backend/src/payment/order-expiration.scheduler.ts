import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { INTERVALO_VERIFICACAO_MS } from '../order/order-payment-deadline';

import { ExpireOrdersService } from './services/expire-orders.service';

/** PEDIDO_EXPIRACAO_ATIVA=false desliga o agendador (padrão: ligado). */
export function expirationEnabled(
  env: Record<string, string | undefined> = process.env,
) {
  return (env.PEDIDO_EXPIRACAO_ATIVA ?? '').trim().toLowerCase() !== 'false';
}

/**
 * Agenda a expiração automática: a cada 5 minutos e uma vez na
 * inicialização da API (sem atrasar o boot). Com várias instâncias, a trava
 * do PostgreSQL em ExpireOrdersService.runScheduled garante uma execução
 * por vez; aqui só se evita sobrepor execuções na mesma instância.
 */
@Injectable()
export class OrderExpirationScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrderExpirationScheduler.name);
  private running = false;

  constructor(private readonly expireOrders: ExpireOrdersService) {}

  onApplicationBootstrap() {
    if (!expirationEnabled()) {
      this.logger.warn(
        'Expiração automática de pedidos desligada (PEDIDO_EXPIRACAO_ATIVA=false).',
      );
      return;
    }

    void this.run();
  }

  @Interval('expiracao-pedidos', INTERVALO_VERIFICACAO_MS)
  handleInterval() {
    return this.run();
  }

  /** false = não executou (desligado ou execução anterior em andamento). */
  async run() {
    if (!expirationEnabled() || this.running) return false;

    this.running = true;

    try {
      await this.expireOrders.runScheduled();
      return true;
    } catch (error) {
      this.logger.error(
        `Falha na expiração automática: ${(error as Error)?.message ?? error}`,
      );
      return false;
    } finally {
      this.running = false;
    }
  }
}
