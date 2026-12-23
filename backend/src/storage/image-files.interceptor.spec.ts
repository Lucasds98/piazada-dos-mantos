import {
  Controller,
  INestApplication,
  Logger,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types';

// Cliente S3 simulado: nenhum upload real
const send = jest.fn<Promise<unknown>, [unknown]>();

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send })),
  PutObjectCommand: jest
    .fn()
    .mockImplementation((input: unknown) => ({ tipo: 'put', input })),
  DeleteObjectCommand: jest
    .fn()
    .mockImplementation((input: unknown) => ({ tipo: 'delete', input })),
}));

import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';

import { ImageFilesInterceptor } from './image-files.interceptor';
import type { UploadedImageFile } from './image-upload.rules';
import { ImageUploadService } from './image-upload.service';
import { StorageModule } from './storage.module';
import { R2_ENV_VARS } from './storage.config';

const ENV_R2 = {
  R2_ACCOUNT_ID: 'abc123def456abc123def456abc123de',
  R2_ACCESS_KEY_ID: 'chave-de-acesso-teste',
  R2_SECRET_ACCESS_KEY: 'segredo-super-secreto-teste',
  R2_BUCKET_NAME: 'piazada-imagens',
  R2_PUBLIC_URL: 'https://img.exemplo.com',
};

@Controller('teste')
class UploadTesteController {
  constructor(private readonly imageUpload: ImageUploadService) {}

  @Post('imagens')
  @UseInterceptors(ImageFilesInterceptor(5))
  imagens(@UploadedFiles() files: UploadedImageFile[]) {
    return this.imageUpload.uploadAll(files, {
      prefix: 'variantes/7/imagens',
      maxCount: 5,
      vazio: 'Nenhuma imagem foi enviada.',
    });
  }

  @Post('fotos')
  @UseInterceptors(ImageFilesInterceptor(10))
  fotos(@UploadedFiles() files: UploadedImageFile[]) {
    return this.imageUpload.uploadAll(files, {
      prefix: 'variantes/7/fotos',
      maxCount: 10,
      vazio: 'Nenhuma foto foi enviada.',
    });
  }
}

async function criarApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    // PrismaModule global (como no app), com o serviço simulado: sem banco
    imports: [PrismaModule, StorageModule],
    controllers: [UploadTesteController],
  })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: false,
  });
  await app.init();
  return app;
}

describe('ImageFilesInterceptor (HTTP, multipart real)', () => {
  const envOriginal = { ...process.env };
  let jpeg: Buffer;

  beforeAll(async () => {
    jpeg = await sharp({
      create: { width: 16, height: 16, channels: 3, background: '#336699' },
    })
      .withExif({ IFD0: { Make: 'CameraTeste' } })
      .jpeg()
      .toBuffer();
  });

  beforeEach(() => {
    send.mockReset();
    send.mockResolvedValue({});
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    for (const nome of R2_ENV_VARS) delete process.env[nome];
  });

  afterEach(() => {
    process.env = { ...envOriginal };
    jest.restoreAllMocks();
  });

  describe('sem R2 configurado', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      for (const nome of R2_ENV_VARS) delete process.env[nome];
      app = await criarApp();
    });

    afterAll(() => app.close());

    it('a aplicação sobe normalmente e o upload responde 503', async () => {
      const response = await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach('files', jpeg, { filename: 'a.jpg', contentType: 'image/jpeg' })
        .expect(503);

      expect((response.body as { message: string }).message).toBe(
        'Armazenamento de imagens não configurado. O envio de imagens está indisponível.',
      );
      expect(send).not.toHaveBeenCalled();
    });
  });

  describe('com R2 configurado', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      Object.assign(process.env, ENV_R2);
      app = await criarApp();
    });

    beforeEach(() => Object.assign(process.env, ENV_R2));

    afterAll(() => app.close());

    function mensagem(response: request.Response): string {
      return (response.body as { message: string }).message;
    }

    it('imagem válida: processada sem metadados e enviada ao R2', async () => {
      const response = await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach('files', jpeg, { filename: 'a.jpg', contentType: 'image/jpeg' })
        .expect(201);

      const [url] = response.body as string[];
      expect(url).toMatch(
        /^https:\/\/img\.exemplo\.com\/variantes\/7\/imagens\/[a-f0-9-]{36}\.jpg$/,
      );

      const { input } = send.mock.calls[0][0] as {
        input: { Body: Buffer; ContentType: string };
      };
      expect(input.ContentType).toBe('image/jpeg');
      expect(input.Body.includes(Buffer.from('CameraTeste'))).toBe(false);
      expect((await sharp(input.Body).metadata()).exif).toBeUndefined();
    });

    it('arquivo acima de 10 MB: 413 sem enviar nada', async () => {
      const grande = Buffer.concat([jpeg, Buffer.alloc(10 * 1024 * 1024)]);

      const response = await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach('files', grande, {
          filename: 'grande.jpg',
          contentType: 'image/jpeg',
        })
        .expect(413);

      expect(mensagem(response)).toBe('Cada imagem pode ter no máximo 10 MB.');
      expect(send).not.toHaveBeenCalled();
    });

    it('total acima de 30 MB: 413 sem enviar nada', async () => {
      // 4 × 7,7 MB = 30,8 MB: passa pelo corte de Content-Length (30 MB +
      // folga do multipart) e é recusado pela soma dos arquivos recebidos
      const quase8 = Buffer.concat([
        jpeg,
        Buffer.alloc(Math.round(7.7 * 1024 * 1024)),
      ]);
      let req = request(app.getHttpServer()).post('/teste/fotos');

      for (let i = 0; i < 4; i++) {
        req = req.attach('files', quase8, {
          filename: `${i}.jpg`,
          contentType: 'image/jpeg',
        });
      }

      const response = await req.expect(413);

      expect(mensagem(response)).toBe(
        'O envio pode ter no máximo 30 MB no total. Envie menos imagens por vez.',
      );
      expect(send).not.toHaveBeenCalled();
    });

    it('Content-Length acima do limite: 413 antes de ler o corpo', async () => {
      const response = await request(app.getHttpServer())
        .post('/teste/imagens')
        .set('Content-Type', 'multipart/form-data; boundary=x')
        .set('Content-Length', String(40 * 1024 * 1024))
        .send('')
        .ok(() => true);

      expect(response.status).toBe(413);
    });

    it('mais arquivos que o limite atual: 400 e nada é enviado', async () => {
      let req = request(app.getHttpServer()).post('/teste/imagens');

      for (let i = 0; i < 6; i++) {
        req = req.attach('files', jpeg, {
          filename: `${i}.jpg`,
          contentType: 'image/jpeg',
        });
      }

      const response = await req.expect(400);

      expect(mensagem(response)).toBe(
        'Envie no máximo 5 imagens por vez, no campo "files".',
      );
      expect(send).not.toHaveBeenCalled();
    });

    it('campo diferente de "files": 400', async () => {
      await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach('arquivo', jpeg, {
          filename: 'a.jpg',
          contentType: 'image/jpeg',
        })
        .expect(400);
    });

    it('MIME falso (texto como image/jpeg): 400 sem envio', async () => {
      const response = await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach('files', Buffer.from('<?php system($_GET[1]); ?>'), {
          filename: 'shell.jpg',
          contentType: 'image/jpeg',
        })
        .expect(400);

      expect(mensagem(response)).toContain(
        'não é uma imagem JPEG, PNG ou WebP',
      );
      expect(send).not.toHaveBeenCalled();
    });

    it('formato não permitido (SVG): 400', async () => {
      await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach(
          'files',
          Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
          {
            filename: 'x.svg',
            contentType: 'image/svg+xml',
          },
        )
        .expect(400);
      expect(send).not.toHaveBeenCalled();
    });

    it('falha do R2: 503 com mensagem amigável e sem objetos órfãos', async () => {
      send
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(
          Object.assign(new Error('falha'), { name: 'InternalError' }),
        )
        .mockResolvedValue({});

      const response = await request(app.getHttpServer())
        .post('/teste/imagens')
        .attach('files', jpeg, { filename: 'a.jpg', contentType: 'image/jpeg' })
        .attach('files', jpeg, { filename: 'b.jpg', contentType: 'image/jpeg' })
        .expect(503);

      expect(mensagem(response)).toBe(
        'Não foi possível enviar as imagens agora. Nenhuma imagem foi alterada; tente novamente.',
      );
      const comandos = send.mock.calls.map(
        (call) => call[0] as { tipo: string; input: { Key: string } },
      );
      expect(comandos.map((c) => c.tipo)).toEqual(['put', 'put', 'delete']);
      // O objeto que chegou a subir é removido
      expect(comandos[2].input.Key).toBe(comandos[0].input.Key);
    });
  });
});
