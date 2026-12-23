import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { PrismaService } from '../prisma/prisma.service';

import { HealthController } from './health.controller';
import { HEALTH_DB_TIMEOUT_MS, HealthService } from './health.service';

describe('GET /api/health', () => {
  let app: INestApplication<App>;
  const prisma = { $queryRaw: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    app = moduleRef.createNestApplication<INestApplication<App>>({
      logger: false,
    });
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    jest.useRealTimers();
    await app.close();
  });

  it('banco disponível: 200 ok, sem cache', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const resposta = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(resposta.body).toEqual({ status: 'ok', database: 'ok' });
    expect(resposta.headers['cache-control']).toBe('no-store');
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('banco indisponível: 503 sem detalhes internos', async () => {
    const falha = Object.assign(
      new Error(
        "Can't reach database server at `db-interno.render:5432` (usuario_secreto)",
      ),
      { code: 'P1001' },
    );
    prisma.$queryRaw.mockRejectedValue(falha);

    const resposta = await request(app.getHttpServer())
      .get('/api/health')
      .expect(503);

    expect(resposta.body).toEqual({
      status: 'error',
      database: 'indisponivel',
    });
    expect(JSON.stringify(resposta.body)).not.toMatch(
      /db-interno|usuario_secreto|P1001/,
    );
  });

  it('banco sem resposta: 503 após o tempo limite', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    prisma.$queryRaw.mockReturnValue(new Promise(() => {}));

    const pendente = app.get(HealthService).check();
    await jest.advanceTimersByTimeAsync(HEALTH_DB_TIMEOUT_MS);

    await expect(pendente).resolves.toEqual({
      status: 'error',
      database: 'indisponivel',
    });
  });
});
