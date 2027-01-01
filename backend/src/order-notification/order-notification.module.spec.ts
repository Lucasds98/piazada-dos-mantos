import { Global, Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service';

import { OrderNotificationModule } from './order-notification.module';
import { OrderNotificationScheduler } from './order-notification.scheduler';

const prisma = { orderNotification: { findMany: jest.fn() } };

@Global()
@Module({
  providers: [{ provide: PrismaService, useValue: prisma }],
  exports: [PrismaService],
})
class FakePrismaModule {}

describe('OrderNotificationModule', () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('sem variáveis: sobe desligado, sem avisos no log e sem tocar no banco', async () => {
    delete process.env.AVISO_ENCOMENDA_EMAIL_ATIVO;
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const moduleRef = await Test.createTestingModule({
      imports: [FakePrismaModule, OrderNotificationModule],
    }).compile();
    await moduleRef.init();

    await expect(moduleRef.get(OrderNotificationScheduler).run()).resolves.toBe(
      false,
    );
    expect(warn).not.toHaveBeenCalled();
    expect(prisma.orderNotification.findMany).not.toHaveBeenCalled();
    await moduleRef.close();
  });
});
