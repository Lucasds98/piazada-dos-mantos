import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import sharp from 'sharp';

import { PrismaService } from '../prisma/prisma.service';

import { ImageStorageService } from './image-storage.service';
import { UploadedImageFile } from './image-upload.rules';
import { ImageUploadService } from './image-upload.service';

const PUBLIC = 'https://img.exemplo.com';
const UUID = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/;

/** Storage simulado: mesmas regras de chave do serviço real, sem rede. */
function criarStorage() {
  return {
    assertConfigured: jest.fn(),
    putObject: jest.fn<Promise<string>, [string, Buffer, string]>((key) =>
      Promise.resolve(`${PUBLIC}/${key}`),
    ),
    deleteObject: jest.fn().mockResolvedValue(undefined),
    keyFromUrl: jest.fn((url?: string | null) =>
      url?.startsWith(`${PUBLIC}/`) ? url.slice(PUBLIC.length + 1) : null,
    ),
  };
}

function criarPrisma() {
  return {
    variantImage: { count: jest.fn().mockResolvedValue(0) },
    productVariantPhoto: { count: jest.fn().mockResolvedValue(0) },
    orderItem: { count: jest.fn().mockResolvedValue(0) },
  };
}

const OPCOES = {
  prefix: 'variantes/7/imagens',
  maxCount: 5,
  vazio: 'Nenhuma imagem foi enviada.',
};

describe('ImageUploadService', () => {
  let storage: ReturnType<typeof criarStorage>;
  let prisma: ReturnType<typeof criarPrisma>;
  let service: ImageUploadService;
  let warn: jest.SpyInstance;
  let jpeg: UploadedImageFile;
  let png: UploadedImageFile;

  beforeAll(async () => {
    const criar = (formato: 'jpeg' | 'png') =>
      sharp({
        create: { width: 8, height: 8, channels: 3, background: '#123456' },
      })
        .toFormat(formato)
        .toBuffer();
    const [a, b] = await Promise.all([criar('jpeg'), criar('png')]);

    jpeg = {
      buffer: a,
      size: a.length,
      mimetype: 'image/jpeg',
      originalname: 'a.jpg',
    };
    png = {
      buffer: b,
      size: b.length,
      mimetype: 'image/png',
      originalname: 'b.png',
    };
  });

  beforeEach(() => {
    storage = criarStorage();
    prisma = criarPrisma();
    service = new ImageUploadService(
      storage as unknown as ImageStorageService,
      prisma as unknown as PrismaService,
    );
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  describe('uploadAll', () => {
    it('envia na ordem recebida, com chaves únicas organizadas por pasta', async () => {
      const urls = await service.uploadAll([jpeg, png], OPCOES);

      expect(urls).toHaveLength(2);
      expect(urls[0]).toMatch(
        new RegExp(`^${PUBLIC}/variantes/7/imagens/${UUID.source}\\.jpg$`),
      );
      expect(urls[1]).toMatch(
        new RegExp(`^${PUBLIC}/variantes/7/imagens/${UUID.source}\\.png$`),
      );
      expect(urls[0]).not.toBe(urls[1]);
      expect(storage.putObject.mock.calls.map((call) => call[2])).toEqual([
        'image/jpeg',
        'image/png',
      ]);
    });

    it('envia um arquivo por vez (sequencial)', async () => {
      let emAndamento = 0;
      let maximo = 0;
      storage.putObject.mockImplementation(async (key: string) => {
        emAndamento++;
        maximo = Math.max(maximo, emAndamento);
        await new Promise((resolve) => setTimeout(resolve, 5));
        emAndamento--;
        return `${PUBLIC}/${key}`;
      });

      await service.uploadAll([jpeg, png, jpeg], OPCOES);

      expect(maximo).toBe(1);
    });

    it('sem R2 configurado: 503 antes de validar ou enviar', async () => {
      storage.assertConfigured.mockImplementation(() => {
        throw new ServiceUnavailableException('não configurado');
      });

      await expect(service.uploadAll([jpeg], OPCOES)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(storage.putObject).not.toHaveBeenCalled();
    });

    it('arquivo inválido: nada é enviado ao R2', async () => {
      const falso = {
        ...jpeg,
        buffer: Buffer.from('texto disfarçado de imagem'),
      };

      await expect(
        service.uploadAll([jpeg, falso], OPCOES),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.putObject).not.toHaveBeenCalled();
    });

    it('falha do R2 no meio do lote: remove o que já tinha subido', async () => {
      storage.putObject
        .mockImplementationOnce((key: string) =>
          Promise.resolve(`${PUBLIC}/${key}`),
        )
        .mockRejectedValueOnce(new ServiceUnavailableException('falha'));

      await expect(
        service.uploadAll([jpeg, png, jpeg], OPCOES),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);

      const enviada = storage.putObject.mock.calls[0][0];
      expect(storage.putObject).toHaveBeenCalledTimes(2);
      expect(storage.deleteObject).toHaveBeenCalledTimes(1);
      expect(storage.deleteObject).toHaveBeenCalledWith(enviada);
    });
  });

  describe('discard', () => {
    it('remove objetos do bucket e ignora caminhos antigos', async () => {
      await service.discard([
        `${PUBLIC}/variantes/7/imagens/x.jpg`,
        '/images/antiga/00.jpg',
      ]);

      expect(storage.deleteObject).toHaveBeenCalledTimes(1);
      expect(storage.deleteObject).toHaveBeenCalledWith(
        'variantes/7/imagens/x.jpg',
      );
    });

    it('falha ao remover só gera log operacional', async () => {
      storage.deleteObject.mockRejectedValue(new Error('R2: Timeout'));

      await expect(
        service.discard([`${PUBLIC}/variantes/7/imagens/x.jpg`]),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('variantes/7/imagens/x.jpg'),
      );
    });
  });

  describe('deleteUnreferenced', () => {
    const URL_A = `${PUBLIC}/variantes/7/imagens/a.jpg`;
    const URL_B = `${PUBLIC}/variantes/7/imagens/b.jpg`;

    it('remove imagens que nada mais referencia', async () => {
      const resultado = await service.deleteUnreferenced([URL_A]);

      expect(storage.deleteObject).toHaveBeenCalledWith(
        'variantes/7/imagens/a.jpg',
      );
      expect(resultado).toEqual({ removidas: 1, mantidas: 0, falhas: 0 });
    });

    it('mantém imagem referenciada por item de pedido (histórico)', async () => {
      prisma.orderItem.count.mockImplementation(
        ({ where }: { where: { imagem: string } }) =>
          Promise.resolve(where.imagem === URL_A ? 1 : 0),
      );

      const resultado = await service.deleteUnreferenced([URL_A, URL_B]);

      expect(prisma.orderItem.count).toHaveBeenCalledWith({
        where: { imagem: URL_A },
      });
      expect(storage.deleteObject).toHaveBeenCalledTimes(1);
      expect(storage.deleteObject).toHaveBeenCalledWith(
        'variantes/7/imagens/b.jpg',
      );
      expect(resultado).toEqual({ removidas: 1, mantidas: 1, falhas: 0 });
    });

    it.each([
      ['imagem de variante', 'variantImage'],
      ['foto de variante', 'productVariantPhoto'],
    ] as const)('mantém imagem ainda usada por %s', async (_caso, modelo) => {
      prisma[modelo].count.mockResolvedValue(1);

      await service.deleteUnreferenced([URL_A]);

      expect(prisma[modelo].count).toHaveBeenCalledWith({
        where: { url: URL_A },
      });
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });

    it('nunca toca caminhos antigos (/images) nem consulta o banco por eles', async () => {
      await service.deleteUnreferenced([
        '/images/brasil/serie-a/flamengo/24-25-01/variants/7/00.jpg',
        null,
        undefined,
        '',
      ]);

      expect(storage.deleteObject).not.toHaveBeenCalled();
      expect(prisma.orderItem.count).not.toHaveBeenCalled();
    });

    it('URLs repetidas são verificadas e removidas uma vez', async () => {
      await service.deleteUnreferenced([URL_A, URL_A]);

      expect(storage.deleteObject).toHaveBeenCalledTimes(1);
    });

    it('falha ao remover: log operacional e segue com as demais', async () => {
      storage.deleteObject
        .mockRejectedValueOnce(new Error('R2: InternalError HTTP 500'))
        .mockResolvedValueOnce(undefined);

      const resultado = await service.deleteUnreferenced([URL_A, URL_B]);

      expect(resultado).toEqual({ removidas: 1, mantidas: 0, falhas: 1 });
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('A troca foi mantida'),
      );
    });
  });
});
