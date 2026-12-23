import { Logger } from '@nestjs/common';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';

import {
  OrderExpirationScheduler,
  expirationEnabled,
} from './order-expiration.scheduler';
import { ExpireOrdersService } from './services/expire-orders.service';

describe('OrderExpirationScheduler', () => {
  const ORIGINAL = process.env.PEDIDO_EXPIRACAO_ATIVA;

  beforeEach(() => {
    delete process.env.PEDIDO_EXPIRACAO_ATIVA;
    for (const level of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
    }
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (ORIGINAL === undefined) delete process.env.PEDIDO_EXPIRACAO_ATIVA;
    else process.env.PEDIDO_EXPIRACAO_ATIVA = ORIGINAL;
  });

  it('ligado por padrão; só "false" desliga', () => {
    expect(expirationEnabled({})).toBe(true);
    expect(expirationEnabled({ PEDIDO_EXPIRACAO_ATIVA: 'true' })).toBe(true);
    expect(expirationEnabled({ PEDIDO_EXPIRACAO_ATIVA: ' FALSE ' })).toBe(
      false,
    );
  });

  it('a cada 5 minutos (intervalo registrado no ScheduleModule) e uma vez na inicialização', async () => {
    const runScheduled = jest.fn(() => Promise.resolve(null));
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        OrderExpirationScheduler,
        { provide: ExpireOrdersService, useValue: { runScheduled } },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    try {
      const intervalo = moduleRef
        .get(SchedulerRegistry)
        .getInterval('expiracao-pedidos') as { _repeat: number };

      expect(intervalo._repeat).toBe(5 * 60 * 1000);
      // Execução da inicialização (sem esperar o primeiro intervalo)
      expect(runScheduled).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it('não sobrepõe execuções na mesma instância', async () => {
    let liberar!: () => void;
    const runScheduled = jest.fn(
      () => new Promise<null>((resolve) => (liberar = () => resolve(null))),
    );
    const scheduler = new OrderExpirationScheduler({
      runScheduled,
    } as unknown as ExpireOrdersService);

    const primeira = scheduler.run();
    await expect(scheduler.run()).resolves.toBe(false);
    liberar();

    await expect(primeira).resolves.toBe(true);
    expect(runScheduled).toHaveBeenCalledTimes(1);

    // Terminada a anterior, a próxima roda normalmente
    runScheduled.mockResolvedValueOnce(null);
    await expect(scheduler.run()).resolves.toBe(true);
  });

  it('desligado: nem na inicialização nem no intervalo', async () => {
    process.env.PEDIDO_EXPIRACAO_ATIVA = 'false';
    const runScheduled = jest.fn();
    const scheduler = new OrderExpirationScheduler({
      runScheduled,
    } as unknown as ExpireOrdersService);

    scheduler.onApplicationBootstrap();
    await expect(scheduler.handleInterval()).resolves.toBe(false);
    expect(runScheduled).not.toHaveBeenCalled();
  });

  it('erro na execução não derruba a API', async () => {
    const scheduler = new OrderExpirationScheduler({
      runScheduled: jest.fn(() => Promise.reject(new Error('falha'))),
    } as unknown as ExpireOrdersService);

    await expect(scheduler.run()).resolves.toBe(false);
  });
});
