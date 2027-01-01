import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import {
  ORDER_NOTIFICATION_CONFIG,
  type OrderNotificationConfig,
} from './order-notification.config';
import { SendOrderNotificationsService } from './services/send-order-notifications.service';

const INTERVALO_MS = 60 * 1000;

/**
 * Envia os avisos pendentes a cada minuto e ao iniciar a API. Desligado
 * (padrão), não consulta o banco.
 */
@Injectable()
export class OrderNotificationScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrderNotificationScheduler.name);
  private running = false;

  constructor(
    private readonly sender: SendOrderNotificationsService,
    @Inject(ORDER_NOTIFICATION_CONFIG)
    private readonly config: OrderNotificationConfig,
  ) {}

  onApplicationBootstrap() {
    void this.run();
  }

  @Interval('avisos-encomenda', INTERVALO_MS)
  handleInterval() {
    return this.run();
  }

  /** false = não executou (desligado ou execução anterior em andamento). */
  async run() {
    if (!this.config.ativo || this.running) return false;

    this.running = true;

    try {
      await this.sender.run();
      return true;
    } catch (error) {
      this.logger.error(
        `Falha no envio dos avisos (${
          (error as { code?: string } | null)?.code ?? 'erro inesperado'
        }).`,
      );
      return false;
    } finally {
      this.running = false;
    }
  }
}
