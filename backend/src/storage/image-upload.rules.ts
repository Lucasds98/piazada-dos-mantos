import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';

/** Limites de upload aprovados: por arquivo e por requisição. */
export const IMAGE_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const IMAGE_MAX_REQUEST_BYTES = 30 * 1024 * 1024;

export type ImageFormat = 'jpeg' | 'png' | 'webp';

export const IMAGE_FORMATS: Record<
  ImageFormat,
  { mimeTypes: string[]; contentType: string; extension: string }
> = {
  jpeg: {
    mimeTypes: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
    contentType: 'image/jpeg',
    extension: 'jpg',
  },
  png: { mimeTypes: ['image/png'], contentType: 'image/png', extension: 'png' },
  webp: {
    mimeTypes: ['image/webp'],
    contentType: 'image/webp',
    extension: 'webp',
  },
};

const FORMATOS_ACEITOS = 'JPEG, PNG ou WebP';

/** Arquivo recebido pelo multer (armazenamento em memória). */
export interface UploadedImageFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface ValidatedImage {
  file: UploadedImageFile;
  format: ImageFormat;
}

export interface ProcessedImage {
  body: Buffer;
  format: ImageFormat;
  contentType: string;
  extension: string;
}

/** Nome para mensagens (sem caminho nem caracteres de controle). */
function nomeExibido(file: UploadedImageFile, index: number): string {
  const base = (file.originalname ?? '').split(/[\\/]/).pop() ?? '';
  const nome = Array.from(base)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('')
    .slice(0, 80);

  return nome ? `"${nome}"` : `nº ${index + 1}`;
}

/** Formato pelo conteúdo (assinatura do arquivo), nunca pela extensão. */
export function detectImageFormat(buffer: Buffer): ImageFormat | null {
  if (!buffer || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  if (
    buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png';
  }

  if (
    buffer.toString('latin1', 0, 4) === 'RIFF' &&
    buffer.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Valida a requisição inteira antes de qualquer envio: quantidade, tamanho
 * por arquivo e total, tipo declarado, assinatura do conteúdo e leitura pelo
 * sharp (formato real, imagem não animada). Qualquer problema recusa tudo.
 */
export async function validateImageFiles(
  files: UploadedImageFile[] | undefined,
  { maxCount, vazio }: { maxCount: number; vazio: string },
): Promise<ValidatedImage[]> {
  if (!files?.length) throw new BadRequestException(vazio);

  if (files.length > maxCount) {
    throw new BadRequestException(
      `Envie no máximo ${maxCount} imagens por vez.`,
    );
  }

  const total = files.reduce((soma, file) => soma + (file.size ?? 0), 0);

  if (total > IMAGE_MAX_REQUEST_BYTES) {
    throw new PayloadTooLargeException(
      'O envio pode ter no máximo 30 MB no total. Envie menos imagens por vez.',
    );
  }

  const validadas: ValidatedImage[] = [];

  // Sequencial: um arquivo decodificado por vez (menos pico de memória)
  for (const [index, file] of files.entries()) {
    const nome = nomeExibido(file, index);

    if ((file.size ?? file.buffer?.length ?? 0) > IMAGE_MAX_FILE_BYTES) {
      throw new PayloadTooLargeException(
        `A imagem ${nome} passa de 10 MB, o limite por arquivo.`,
      );
    }

    const declarado = (file.mimetype ?? '').toLowerCase();
    const permitido = Object.values(IMAGE_FORMATS).some((formato) =>
      formato.mimeTypes.includes(declarado),
    );

    if (!permitido) {
      throw new BadRequestException(
        `O arquivo ${nome} não é uma imagem aceita. Envie ${FORMATOS_ACEITOS}.`,
      );
    }

    const format = detectImageFormat(file.buffer);

    if (!format) {
      throw new BadRequestException(
        `O conteúdo do arquivo ${nome} não é uma imagem ${FORMATOS_ACEITOS} válida.`,
      );
    }

    if (!IMAGE_FORMATS[format].mimeTypes.includes(declarado)) {
      throw new BadRequestException(
        `O conteúdo do arquivo ${nome} não corresponde ao tipo informado.`,
      );
    }

    let metadata: sharp.Metadata;

    try {
      metadata = await sharp(file.buffer, { failOn: 'error' }).metadata();
    } catch {
      throw new BadRequestException(
        `O arquivo ${nome} está corrompido ou não pôde ser lido como imagem.`,
      );
    }

    if (metadata.format !== format || !metadata.width || !metadata.height) {
      throw new BadRequestException(
        `O arquivo ${nome} está corrompido ou não pôde ser lido como imagem.`,
      );
    }

    if ((metadata.pages ?? 1) > 1) {
      throw new BadRequestException(
        `A imagem ${nome} é animada. Envie uma imagem estática.`,
      );
    }

    validadas.push({ file, format });
  }

  return validadas;
}

/**
 * Decodifica e regrava no mesmo formato: orientação EXIF aplicada, sem
 * metadados (EXIF, GPS, XMP, ICC convertido para sRGB), transparência de
 * PNG/WebP preservada e sem redimensionar. JPEG e WebP com qualidade 90
 * (sem perda visual perceptível); PNG continua sem perdas.
 */
export async function processImage({
  file,
  format,
}: ValidatedImage): Promise<ProcessedImage> {
  const imagem = sharp(file.buffer, { failOn: 'error' }).rotate();

  let saida: sharp.Sharp;

  if (format === 'jpeg') {
    saida = imagem.jpeg({ quality: 90, chromaSubsampling: '4:4:4' });
  } else if (format === 'png') {
    saida = imagem.png({ compressionLevel: 9 });
  } else {
    saida = imagem.webp({
      quality: 90,
      alphaQuality: 100,
      smartSubsample: true,
    });
  }

  let body: Buffer;

  try {
    body = await saida.toBuffer();
  } catch {
    throw new BadRequestException(
      `O arquivo ${nomeExibido(file, 0)} está corrompido ou não pôde ser lido como imagem.`,
    );
  }

  return {
    body,
    format,
    contentType: IMAGE_FORMATS[format].contentType,
    extension: IMAGE_FORMATS[format].extension,
  };
}
