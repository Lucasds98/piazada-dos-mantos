import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import {
  DEV_CORS_ORIGINS,
  buildCorsOptions,
  resolveCorsOrigins,
} from './cors.config';
import { isProductionEnv } from './runtime-env';

const LOJA = 'https://loja.exemplo.com.br';
const STAGING = 'https://piazada-git-develop-equipe.vercel.app';

describe('resolveCorsOrigins', () => {
  it('desenvolvimento sem a variável: localhost:3000 e localhost:5173', () => {
    expect(resolveCorsOrigins({})).toEqual([...DEV_CORS_ORIGINS]);
    expect(resolveCorsOrigins({ BACKEND_CORS_ORIGINS: '  ' })).toEqual([
      ...DEV_CORS_ORIGINS,
    ]);
  });

  it('várias origens: separa por vírgula, tira espaços e duplicadas', () => {
    expect(
      resolveCorsOrigins({
        BACKEND_CORS_ORIGINS: ` ${LOJA} ,${STAGING}/, ,${LOJA}`,
      }),
    ).toEqual([LOJA, STAGING]);
  });

  it('normaliza maiúsculas do host para a forma enviada pelo navegador', () => {
    expect(
      resolveCorsOrigins({
        BACKEND_CORS_ORIGINS: 'https://Loja.Exemplo.com.br',
      }),
    ).toEqual([LOJA]);
  });

  it.each([
    ['*', /curingas/],
    ['https://*.vercel.app', /curingas/],
    ['loja.exemplo.com.br', /origem inválida/],
    ['ftp://loja.exemplo.com.br', /origem inválida/],
    [`${LOJA}/api`, /sem caminho/],
    [`${LOJA}?x=1`, /sem caminho/],
  ])('recusa "%s"', (valor, mensagem) => {
    expect(() => resolveCorsOrigins({ BACKEND_CORS_ORIGINS: valor })).toThrow(
      mensagem,
    );
  });

  it('produção sem a variável: erro claro (sem padrão permissivo)', () => {
    expect(() => resolveCorsOrigins({ NODE_ENV: 'production' })).toThrow(
      /BACKEND_CORS_ORIGINS é obrigatória em produção/,
    );
    expect(() => resolveCorsOrigins({ RENDER: 'true' })).toThrow(
      /obrigatória em produção/,
    );
  });

  it('produção: só https', () => {
    expect(() =>
      resolveCorsOrigins({
        NODE_ENV: 'production',
        BACKEND_CORS_ORIGINS: `${LOJA},http://localhost:3000`,
      }),
    ).toThrow(/só origens https/);
    expect(
      resolveCorsOrigins({
        NODE_ENV: 'production',
        BACKEND_CORS_ORIGINS: `${LOJA},${STAGING}`,
      }),
    ).toEqual([LOJA, STAGING]);
  });

  it('ambiente: NODE_ENV=production ou serviço da Render', () => {
    expect(isProductionEnv({})).toBe(false);
    expect(isProductionEnv({ NODE_ENV: 'development' })).toBe(false);
    expect(isProductionEnv({ NODE_ENV: 'production' })).toBe(true);
    expect(isProductionEnv({ RENDER: 'true' })).toBe(true);
  });
});

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

/** App mínima com o CORS real de main.ts (enableCors + buildCorsOptions). */
async function criarApp(env: Record<string, string | undefined>) {
  const moduleRef = await Test.createTestingModule({
    controllers: [PingController],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: false,
  });

  app.setGlobalPrefix('api');
  app.enableCors(buildCorsOptions(env));
  await app.init();

  return app;
}

describe('CORS na requisição HTTP', () => {
  let app: INestApplication<App>;

  afterEach(async () => {
    await app?.close();
  });

  const preflight = (origem: string) =>
    request(app.getHttpServer())
      .options('/api/ping')
      .set('Origin', origem)
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

  it('origem permitida: cabeçalhos de CORS com a origem exata', async () => {
    app = await criarApp({
      NODE_ENV: 'production',
      BACKEND_CORS_ORIGINS: LOJA,
    });

    const resposta = await preflight(LOJA).expect(204);

    expect(resposta.headers['access-control-allow-origin']).toBe(LOJA);
    expect(resposta.headers['access-control-allow-methods']).toContain('PATCH');
    expect(
      resposta.headers['access-control-allow-headers'].toLowerCase(),
    ).toContain('authorization');

    const get = await request(app.getHttpServer())
      .get('/api/ping')
      .set('Origin', LOJA)
      .expect(200);

    expect(get.headers['access-control-allow-origin']).toBe(LOJA);
  });

  it('origem não permitida (inclusive outro *.vercel.app): sem cabeçalhos', async () => {
    app = await criarApp({
      NODE_ENV: 'production',
      BACKEND_CORS_ORIGINS: `${LOJA},${STAGING}`,
    });

    for (const origem of [
      'https://site-malicioso.vercel.app',
      'https://loja.exemplo.com.br.atacante.com',
      'http://loja.exemplo.com.br',
    ]) {
      const resposta = await preflight(origem);

      expect(resposta.headers['access-control-allow-origin']).toBeUndefined();
    }
  });

  it('várias origens: cada uma recebe a própria origem, nunca *', async () => {
    app = await criarApp({ BACKEND_CORS_ORIGINS: `${LOJA}, ${STAGING}` });

    for (const origem of [LOJA, STAGING]) {
      const resposta = await preflight(origem);

      expect(resposta.headers['access-control-allow-origin']).toBe(origem);
    }
  });

  it('desenvolvimento sem a variável: localhost liberado, outras não', async () => {
    app = await criarApp({});

    expect(
      (await preflight('http://localhost:3000')).headers[
        'access-control-allow-origin'
      ],
    ).toBe('http://localhost:3000');
    expect(
      (await preflight('http://localhost:5173')).headers[
        'access-control-allow-origin'
      ],
    ).toBe('http://localhost:5173');
    expect(
      (await preflight(LOJA)).headers['access-control-allow-origin'],
    ).toBeUndefined();
  });

  it('sem Origin (servidor a servidor, ex.: webhook): segue normalmente', async () => {
    app = await criarApp({
      NODE_ENV: 'production',
      BACKEND_CORS_ORIGINS: LOJA,
    });

    const resposta = await request(app.getHttpServer())
      .get('/api/ping')
      .expect(200);

    expect(resposta.body).toEqual({ ok: true });
    expect(resposta.headers['access-control-allow-origin']).toBeUndefined();
  });
});
