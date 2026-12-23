import {
  BadRequestException,
  HttpException,
  PayloadTooLargeException,
} from '@nestjs/common';
import sharp from 'sharp';

import {
  IMAGE_MAX_FILE_BYTES,
  IMAGE_MAX_REQUEST_BYTES,
  UploadedImageFile,
  detectImageFormat,
  processImage,
  validateImageFiles,
} from './image-upload.rules';

/** Imagens reais geradas em memória para os testes. */
async function gerar(
  formato: 'jpeg' | 'png' | 'webp' | 'gif',
  opcoes: { width?: number; height?: number; alpha?: boolean } = {},
): Promise<Buffer> {
  const { width = 40, height = 20, alpha = false } = opcoes;
  const imagem = sharp({
    create: {
      width,
      height,
      channels: alpha ? 4 : 3,
      background: alpha
        ? { r: 200, g: 30, b: 30, alpha: 0.5 }
        : { r: 200, g: 30, b: 30 },
    },
  });

  return imagem.toFormat(formato).toBuffer();
}

function arquivo(
  buffer: Buffer,
  mimetype: string,
  originalname = 'camisa.jpg',
  size = buffer.length,
): UploadedImageFile {
  return { buffer, mimetype, originalname, size };
}

const OPCOES = { maxCount: 5, vazio: 'Nenhuma imagem foi enviada.' };

async function erroDe(promessa: Promise<unknown>): Promise<HttpException> {
  try {
    await promessa;
  } catch (error) {
    return error as HttpException;
  }

  throw new Error('era esperado um erro');
}

describe('image-upload.rules', () => {
  let jpeg: Buffer;
  let png: Buffer;
  let webp: Buffer;
  let gif: Buffer;

  beforeAll(async () => {
    [jpeg, png, webp, gif] = await Promise.all([
      gerar('jpeg'),
      gerar('png'),
      gerar('webp'),
      gerar('gif'),
    ]);
  });

  describe('limites aprovados', () => {
    it('10 MB por arquivo e 30 MB por requisição', () => {
      expect(IMAGE_MAX_FILE_BYTES).toBe(10 * 1024 * 1024);
      expect(IMAGE_MAX_REQUEST_BYTES).toBe(30 * 1024 * 1024);
    });
  });

  describe('detectImageFormat (assinatura do conteúdo)', () => {
    it('reconhece JPEG, PNG e WebP reais', () => {
      expect(detectImageFormat(jpeg)).toBe('jpeg');
      expect(detectImageFormat(png)).toBe('png');
      expect(detectImageFormat(webp)).toBe('webp');
    });

    it('não reconhece GIF, texto nem arquivo vazio', () => {
      expect(detectImageFormat(gif)).toBeNull();
      expect(
        detectImageFormat(Buffer.from('<?php echo 1; ?> texto')),
      ).toBeNull();
      expect(detectImageFormat(Buffer.alloc(0))).toBeNull();
    });
  });

  describe('validateImageFiles', () => {
    it('aceita JPEG, PNG e WebP válidos, na ordem enviada', async () => {
      const validadas = await validateImageFiles(
        [
          arquivo(jpeg, 'image/jpeg', 'a.jpg'),
          arquivo(png, 'image/png', 'b.png'),
          arquivo(webp, 'image/webp', 'c.webp'),
        ],
        OPCOES,
      );

      expect(validadas.map((item) => item.format)).toEqual([
        'jpeg',
        'png',
        'webp',
      ]);
    });

    it('não confia na extensão: o formato vem do conteúdo', async () => {
      const [validada] = await validateImageFiles(
        [arquivo(png, 'image/png', 'foto.jpg')],
        OPCOES,
      );

      expect(validada.format).toBe('png');
    });

    it('nenhum arquivo: 400 com a mensagem do fluxo', async () => {
      const erro = await erroDe(validateImageFiles([], OPCOES));

      expect(erro).toBeInstanceOf(BadRequestException);
      expect(erro.message).toBe('Nenhuma imagem foi enviada.');
      await expect(validateImageFiles(undefined, OPCOES)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('mais arquivos que o permitido: recusa tudo', async () => {
      const arquivos = Array.from({ length: 6 }, () =>
        arquivo(jpeg, 'image/jpeg'),
      );

      const erro = await erroDe(validateImageFiles(arquivos, OPCOES));

      expect(erro).toBeInstanceOf(BadRequestException);
      expect(erro.message).toBe('Envie no máximo 5 imagens por vez.');
    });

    it('arquivo acima de 10 MB: 413', async () => {
      const erro = await erroDe(
        validateImageFiles(
          [arquivo(jpeg, 'image/jpeg', 'grande.jpg', IMAGE_MAX_FILE_BYTES + 1)],
          OPCOES,
        ),
      );

      expect(erro).toBeInstanceOf(PayloadTooLargeException);
      expect(erro.message).toBe(
        'A imagem "grande.jpg" passa de 10 MB, o limite por arquivo.',
      );
    });

    it('arquivo com exatamente 10 MB passa pelo limite de tamanho', async () => {
      const validadas = await validateImageFiles(
        [arquivo(jpeg, 'image/jpeg', 'limite.jpg', IMAGE_MAX_FILE_BYTES)],
        OPCOES,
      );

      expect(validadas).toHaveLength(1);
    });

    it('total acima de 30 MB: 413 e nenhum arquivo é lido', async () => {
      const metadata = jest.spyOn(sharp.prototype, 'metadata');
      const arquivos = Array.from({ length: 4 }, (_, i) =>
        arquivo(jpeg, 'image/jpeg', `${i}.jpg`, 8 * 1024 * 1024),
      );

      const erro = await erroDe(validateImageFiles(arquivos, OPCOES));

      expect(erro).toBeInstanceOf(PayloadTooLargeException);
      expect(erro.message).toBe(
        'O envio pode ter no máximo 30 MB no total. Envie menos imagens por vez.',
      );
      expect(metadata).not.toHaveBeenCalled();
      metadata.mockRestore();
    });

    it('tipo declarado fora da lista (GIF): 400', async () => {
      const erro = await erroDe(
        validateImageFiles([arquivo(gif, 'image/gif', 'anim.gif')], OPCOES),
      );

      expect(erro).toBeInstanceOf(BadRequestException);
      expect(erro.message).toBe(
        'O arquivo "anim.gif" não é uma imagem aceita. Envie JPEG, PNG ou WebP.',
      );
    });

    it('MIME falso: texto enviado como image/jpeg é recusado', async () => {
      const falso = Buffer.from('<script>alert(1)</script> não sou imagem');

      const erro = await erroDe(
        validateImageFiles([arquivo(falso, 'image/jpeg', 'x.jpg')], OPCOES),
      );

      expect(erro).toBeInstanceOf(BadRequestException);
      expect(erro.message).toBe(
        'O conteúdo do arquivo "x.jpg" não é uma imagem JPEG, PNG ou WebP válida.',
      );
    });

    it('MIME falso: GIF real enviado como image/png é recusado', async () => {
      await expect(
        validateImageFiles([arquivo(gif, 'image/png', 'x.png')], OPCOES),
      ).rejects.toThrow(BadRequestException);
    });

    it('conteúdo diferente do tipo declarado (PNG como image/jpeg): 400', async () => {
      const erro = await erroDe(
        validateImageFiles([arquivo(png, 'image/jpeg', 'x.jpg')], OPCOES),
      );

      expect(erro.message).toBe(
        'O conteúdo do arquivo "x.jpg" não corresponde ao tipo informado.',
      );
    });

    it('assinatura válida com conteúdo corrompido: 400', async () => {
      const corrompido = Buffer.concat([
        jpeg.subarray(0, 4),
        Buffer.alloc(200, 0x41),
      ]);

      const erro = await erroDe(
        validateImageFiles(
          [arquivo(corrompido, 'image/jpeg', 'x.jpg')],
          OPCOES,
        ),
      );

      expect(erro).toBeInstanceOf(BadRequestException);
      expect(erro.message).toBe(
        'O arquivo "x.jpg" está corrompido ou não pôde ser lido como imagem.',
      );
    });

    it('WebP animado: 400', async () => {
      // Quadros diferentes (quadros iguais seriam fundidos pelo encoder)
      const quadros = await Promise.all(
        ['#cc0000', '#00cc00'].map((background) =>
          sharp({ create: { width: 10, height: 10, channels: 3, background } })
            .png()
            .toBuffer(),
        ),
      );
      const animado = await sharp(quadros, { join: { animated: true } })
        .webp({ loop: 0, delay: [100, 100] })
        .toBuffer();
      expect((await sharp(animado).metadata()).pages).toBe(2);

      const erro = await erroDe(
        validateImageFiles(
          [arquivo(animado, 'image/webp', 'anim.webp')],
          OPCOES,
        ),
      );

      expect(erro).toBeInstanceOf(BadRequestException);
      expect(erro.message).toBe(
        'A imagem "anim.webp" é animada. Envie uma imagem estática.',
      );
    });

    it('um arquivo inválido no lote recusa a requisição inteira', async () => {
      await expect(
        validateImageFiles(
          [
            arquivo(jpeg, 'image/jpeg', 'ok.jpg'),
            arquivo(
              Buffer.from('texto qualquer aqui'),
              'image/png',
              'ruim.png',
            ),
          ],
          OPCOES,
        ),
      ).rejects.toThrow('"ruim.png"');
    });

    it('nome exibido sem caminho nem caracteres de controle', async () => {
      const erro = await erroDe(
        validateImageFiles(
          [arquivo(gif, 'image/gif', 'C:\\pasta\\x\u0000y\n.gif')],
          OPCOES,
        ),
      );

      expect(erro.message).toContain('"xy.gif"');
    });
  });

  describe('processImage (privacidade e fidelidade)', () => {
    it('JPEG: remove EXIF/GPS, aplica a orientação e mantém o formato', async () => {
      // 40x20 com orientação 6 (girar 90°) e metadados de câmera/GPS
      const comExif = await sharp(jpeg)
        .withExif({
          IFD0: { Make: 'CameraTeste', Model: 'Modelo X' },
          IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '25/1 25/1 0/1' },
        })
        .withMetadata({ orientation: 6 })
        .jpeg()
        .toBuffer();
      const antes = await sharp(comExif).metadata();
      expect(antes.exif).toBeDefined();
      expect(comExif.includes(Buffer.from('CameraTeste'))).toBe(true);
      expect(antes.orientation).toBe(6);

      const resultado = await processImage({
        file: arquivo(comExif, 'image/jpeg'),
        format: 'jpeg',
      });
      const depois = await sharp(resultado.body).metadata();

      expect(resultado.contentType).toBe('image/jpeg');
      expect(resultado.extension).toBe('jpg');
      expect(depois.format).toBe('jpeg');
      expect(depois.exif).toBeUndefined();
      expect(depois.xmp).toBeUndefined();
      expect(depois.orientation).toBeUndefined();
      expect(resultado.body.includes(Buffer.from('CameraTeste'))).toBe(false);
      // Rotação aplicada nos pixels: 40x20 vira 20x40
      expect([depois.width, depois.height]).toEqual([20, 40]);
    });

    it('não redimensiona imagens grandes', async () => {
      const grande = await gerar('jpeg', { width: 3000, height: 2000 });

      const resultado = await processImage({
        file: arquivo(grande, 'image/jpeg'),
        format: 'jpeg',
      });
      const depois = await sharp(resultado.body).metadata();

      expect([depois.width, depois.height]).toEqual([3000, 2000]);
    });

    it('JPEG com qualidade alta (sem degradação perceptível)', async () => {
      const resultado = await processImage({
        file: arquivo(jpeg, 'image/jpeg'),
        format: 'jpeg',
      });
      const { data } = await sharp(resultado.body)
        .raw()
        .toBuffer({ resolveWithObject: true });

      // Cor sólida (200,30,30): desvio mínimo depois da regravação
      expect(Math.abs(data[0] - 200)).toBeLessThanOrEqual(3);
      expect(Math.abs(data[1] - 30)).toBeLessThanOrEqual(3);
      expect(Math.abs(data[2] - 30)).toBeLessThanOrEqual(3);
    });

    it.each([
      ['png', 'image/png', 'png'],
      ['webp', 'image/webp', 'webp'],
    ] as const)(
      '%s: preserva o formato e a transparência',
      async (formato, contentType, extensao) => {
        const original = await gerar(formato, { alpha: true });

        const resultado = await processImage({
          file: arquivo(original, contentType),
          format: formato,
        });
        const depois = await sharp(resultado.body).metadata();
        const { data } = await sharp(resultado.body)
          .raw()
          .toBuffer({ resolveWithObject: true });

        expect(resultado.contentType).toBe(contentType);
        expect(resultado.extension).toBe(extensao);
        expect(depois.format).toBe(formato);
        expect(depois.hasAlpha).toBe(true);
        expect(depois.exif).toBeUndefined();
        // Alfa 0.5 ≈ 128 preservado
        expect(Math.abs(data[3] - 128)).toBeLessThanOrEqual(2);
      },
    );

    it('PNG sem perdas: os pixels são idênticos', async () => {
      const original = await gerar('png', { alpha: true });

      const resultado = await processImage({
        file: arquivo(original, 'image/png'),
        format: 'png',
      });

      const [a, b] = await Promise.all(
        [original, resultado.body].map((buffer) =>
          sharp(buffer).raw().toBuffer(),
        ),
      );
      expect(b.equals(a)).toBe(true);
    });
  });
});
