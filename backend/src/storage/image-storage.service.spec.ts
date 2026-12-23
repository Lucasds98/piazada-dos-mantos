import { Logger, ServiceUnavailableException } from '@nestjs/common';

// Cliente S3 simulado: nenhum teste fala com a Cloudflare
const send = jest.fn<Promise<unknown>, [unknown]>();
const clientConfigs: unknown[] = [];

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation((config: unknown) => {
    clientConfigs.push(config);
    return { send };
  }),
  PutObjectCommand: jest
    .fn()
    .mockImplementation((input: unknown) => ({ tipo: 'put', input })),
  DeleteObjectCommand: jest
    .fn()
    .mockImplementation((input: unknown) => ({ tipo: 'delete', input })),
}));

import {
  ImageStorageService,
  STORAGE_FALHA_ENVIO,
  STORAGE_NAO_CONFIGURADO,
} from './image-storage.service';
import { R2_ENV_VARS } from './storage.config';

const ENV_R2 = {
  R2_ACCOUNT_ID: 'abc123def456abc123def456abc123de',
  R2_ACCESS_KEY_ID: 'chave-de-acesso-teste',
  R2_SECRET_ACCESS_KEY: 'segredo-super-secreto-teste',
  R2_BUCKET_NAME: 'piazada-imagens',
  R2_PUBLIC_URL: 'https://img.exemplo.com',
};

const KEY = 'variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg';

describe('ImageStorageService', () => {
  const envOriginal = { ...process.env };
  let warn: jest.SpyInstance<void, unknown[]>;
  let error: jest.SpyInstance<void, unknown[]>;

  function configurar(env: Partial<typeof ENV_R2> | null) {
    for (const nome of R2_ENV_VARS) delete process.env[nome];
    Object.assign(process.env, env ?? {});
  }

  beforeEach(() => {
    send.mockReset();
    clientConfigs.length = 0;
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    process.env = { ...envOriginal };
    jest.restoreAllMocks();
  });

  /** Tudo que foi logado, para conferir que nenhum segredo vazou. */
  function logs(): string {
    return [...warn.mock.calls, ...error.mock.calls].flat().join('\n');
  }

  describe('sem configuração do R2', () => {
    beforeEach(() => configurar(null));

    it('qualquer operação responde 503 com mensagem clara', async () => {
      const storage = new ImageStorageService();

      expect(() => storage.assertConfigured()).toThrow(
        new ServiceUnavailableException(STORAGE_NAO_CONFIGURADO),
      );
      await expect(
        storage.putObject(KEY, Buffer.from('x'), 'image/jpeg'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      await expect(storage.deleteObject(KEY)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(send).not.toHaveBeenCalled();
    });

    it('avisa no log uma vez, citando só os nomes das variáveis', () => {
      const storage = new ImageStorageService();

      expect(() => storage.assertConfigured()).toThrow();
      expect(() => storage.assertConfigured()).toThrow();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(logs()).toContain('R2_BUCKET_NAME');
    });

    it('configuração parcial também é tratada como ausente', () => {
      configurar({ ...ENV_R2, R2_SECRET_ACCESS_KEY: '' });
      const storage = new ImageStorageService();

      expect(() => storage.assertConfigured()).toThrow(
        ServiceUnavailableException,
      );
      expect(logs()).toContain('R2_SECRET_ACCESS_KEY');
      expect(logs()).not.toContain(ENV_R2.R2_ACCESS_KEY_ID);
    });

    it('keyFromUrl não lança e não reconhece nenhuma URL', () => {
      const storage = new ImageStorageService();

      expect(storage.keyFromUrl(`${ENV_R2.R2_PUBLIC_URL}/${KEY}`)).toBeNull();
    });
  });

  describe('com o R2 configurado', () => {
    let storage: ImageStorageService;

    beforeEach(() => {
      configurar(ENV_R2);
      storage = new ImageStorageService();
    });

    it('envia o objeto ao bucket e devolve a URL pública', async () => {
      send.mockResolvedValue({});
      const body = Buffer.from('conteudo');

      const url = await storage.putObject(KEY, body, 'image/jpeg');

      expect(url).toBe(`https://img.exemplo.com/${KEY}`);
      expect(send).toHaveBeenCalledWith({
        tipo: 'put',
        input: {
          Bucket: 'piazada-imagens',
          Key: KEY,
          Body: body,
          ContentType: 'image/jpeg',
          ContentLength: body.length,
          CacheControl: 'public, max-age=31536000, immutable',
        },
      });
    });

    it('cria o cliente S3 uma vez, com o endpoint do R2', async () => {
      send.mockResolvedValue({});

      await storage.putObject(KEY, Buffer.from('a'), 'image/jpeg');
      await storage.putObject(KEY, Buffer.from('b'), 'image/jpeg');

      expect(clientConfigs).toHaveLength(1);
      expect(clientConfigs[0]).toMatchObject({
        region: 'auto',
        endpoint: `https://${ENV_R2.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      });
    });

    it('falha no R2: 503 com mensagem amigável e log sem segredos', async () => {
      send.mockRejectedValue(
        Object.assign(
          new Error(`AccessDenied ${ENV_R2.R2_SECRET_ACCESS_KEY}`),
          {
            name: 'AccessDenied',
            $metadata: { httpStatusCode: 403 },
          },
        ),
      );

      await expect(
        storage.putObject(KEY, Buffer.from('x'), 'image/jpeg'),
      ).rejects.toThrow(new ServiceUnavailableException(STORAGE_FALHA_ENVIO));

      expect(logs()).toContain('AccessDenied HTTP 403');
      expect(logs()).toContain(KEY);
      for (const valor of [
        ENV_R2.R2_ACCESS_KEY_ID,
        ENV_R2.R2_SECRET_ACCESS_KEY,
        ENV_R2.R2_ACCOUNT_ID,
      ]) {
        expect(logs()).not.toContain(valor);
      }
    });

    it('remove o objeto pelo nome da chave', async () => {
      send.mockResolvedValue({});

      await storage.deleteObject(KEY);

      expect(send).toHaveBeenCalledWith({
        tipo: 'delete',
        input: { Bucket: 'piazada-imagens', Key: KEY },
      });
    });

    it('falha ao remover: erro resumido, sem detalhes da requisição', async () => {
      send.mockRejectedValue(
        Object.assign(new Error('detalhe interno'), {
          name: 'InternalError',
          $metadata: { httpStatusCode: 500 },
        }),
      );

      await expect(storage.deleteObject(KEY)).rejects.toThrow(
        'R2: InternalError HTTP 500',
      );
    });

    it('keyFromUrl reconhece só objetos deste bucket gerados pela aplicação', () => {
      expect(storage.keyFromUrl(`https://img.exemplo.com/${KEY}`)).toBe(KEY);

      for (const url of [
        // Caminhos antigos do disco local
        '/images/brasil/serie-a/flamengo/24-25-01/variants/7/00.jpg',
        // Outro domínio
        `https://outro.exemplo.com/${KEY}`,
        // Domínio parecido (prefixo sem a barra)
        `https://img.exemplo.com.evil.com/${KEY}`,
        // Tentativa de sair da pasta
        'https://img.exemplo.com/variantes/../segredo/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg',
        // Chave fora do padrão (não gerada pela aplicação)
        'https://img.exemplo.com/variantes/7/imagens/foto.jpg',
        'https://img.exemplo.com/',
        '',
        null,
        undefined,
      ]) {
        expect(storage.keyFromUrl(url)).toBeNull();
      }
    });
  });
});
