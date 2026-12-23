import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
  Type,
  mixin,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { Observable } from 'rxjs';

import { ImageUploadService } from './image-upload.service';
import {
  IMAGE_MAX_FILE_BYTES,
  IMAGE_MAX_REQUEST_BYTES,
} from './image-upload.rules';

/** Folga para os delimitadores e cabeçalhos do multipart. */
const MULTIPART_FOLGA_BYTES = 1024 * 1024;

/** Máximo de bytes do corpo lidos do cliente (30 MB de imagens + folga). */
export const IMAGE_MAX_BODY_BYTES =
  IMAGE_MAX_REQUEST_BYTES + MULTIPART_FOLGA_BYTES;

/**
 * Depois de responder 413, o resto do corpo é lido e descartado (sem guardar)
 * por até este tempo antes de fechar a conexão. Fechar com dados não lidos
 * gera RST no TCP, e o cliente (no Windows, sempre) perde a resposta 413.
 */
const DESCARTE_APOS_RECUSA_MS = 5_000;

const LIMITE_TOTAL =
  'O envio pode ter no máximo 30 MB no total. Envie menos imagens por vez.';

/**
 * FilesInterceptor('files', maxCount) com os limites de imagem:
 *  - sem R2 configurado: 503 antes de ler o corpo;
 *  - Content-Length acima do limite: 413 antes de ler o corpo;
 *  - durante a leitura, os bytes do corpo são contados (vale também para
 *    Transfer-Encoding: chunked, sem Content-Length): passou do limite, a
 *    leitura é interrompida, o que já foi lido é descartado e a resposta é
 *    413 com a conexão encerrada em seguida;
 *  - multer em memória com 10 MB por arquivo e no máximo `maxCount`
 *    arquivos (excedeu: a requisição inteira é recusada);
 *  - soma dos arquivos recebidos acima de 30 MB: 413.
 * Mensagens do multer traduzidas para o português.
 */
export function ImageFilesInterceptor(maxCount: number): Type<NestInterceptor> {
  const Base = FilesInterceptor('files', maxCount, {
    storage: memoryStorage(),
    limits: {
      fileSize: IMAGE_MAX_FILE_BYTES,
      files: maxCount,
      fields: 10,
      parts: maxCount + 10,
    },
  });

  @Injectable()
  class ImageFilesMixin extends Base {
    constructor(
      @Inject(ImageUploadService)
      private readonly imageUpload: ImageUploadService,
    ) {
      super();
    }

    async intercept(
      context: ExecutionContext,
      next: CallHandler,
    ): Promise<Observable<unknown>> {
      this.imageUpload.assertAvailable();

      const http = context.switchToHttp();
      const req = http.getRequest<Request>();
      const res = http.getResponse<Response>();
      const declarado = Number(req.headers['content-length']);

      if (declarado > IMAGE_MAX_BODY_BYTES) {
        descartarRestoAposResposta(req, res);
        throw new PayloadTooLargeException(LIMITE_TOTAL);
      }

      const excesso = new PayloadTooLargeException(LIMITE_TOTAL);
      let recebidos = 0;
      let rejeitarExcesso: (error: Error) => void = () => undefined;
      const corpoExcedido = new Promise<never>((_, reject) => {
        rejeitarExcesso = reject;
      });

      // Registrado antes de o multer ligar o fluxo (no mesmo tick): todo
      // pedaço do corpo passa por aqui, qualquer que seja o enquadramento.
      const contar = (chunk: Buffer) => {
        recebidos += chunk.length;

        if (recebidos <= IMAGE_MAX_BODY_BYTES) return;

        req.off('data', contar);
        rejeitarExcesso(excesso);
        descartarRestoAposResposta(req, res);
        // O multer desliga o busboy (nada mais é guardado) e descarta os
        // arquivos já recebidos em memória
        req.emit('error', excesso);
      };

      req.on('data', contar);

      const leitura = Promise.resolve(super.intercept(context, next));
      // Depois do excesso, a rejeição do multer é esperada e ignorada
      leitura.catch(() => undefined);

      let resultado: Observable<unknown>;

      try {
        resultado = await Promise.race([leitura, corpoExcedido]);
      } catch (error) {
        throw error === excesso ? excesso : traduzirErroMulter(error, maxCount);
      } finally {
        req.off('data', contar);
      }

      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const total = files.reduce((soma, file) => soma + file.size, 0);

      if (total > IMAGE_MAX_REQUEST_BYTES) {
        throw new PayloadTooLargeException(LIMITE_TOTAL);
      }

      return resultado;
    }
  }

  return mixin(ImageFilesMixin);
}

/**
 * Recusa antes do fim do corpo: depois de enviada a resposta, o restante é
 * lido e descartado por no máximo DESCARTE_APOS_RECUSA_MS e a conexão é
 * encerrada (não é reaproveitada). Sem "Connection: close" de propósito: com
 * ele, o Node fecha o socket logo após a resposta, com dados pendentes.
 */
function descartarRestoAposResposta(req: Request, res: Response): void {
  res.once('finish', () => {
    // Corpo já lido por inteiro: conexão normal, nada a descartar
    if (req.readableEnded) return;

    const limite = setTimeout(() => req.destroy(), DESCARTE_APOS_RECUSA_MS);
    limite.unref();
    req.once('close', () => clearTimeout(limite));
    req.once('end', () => {
      clearTimeout(limite);
      req.socket.end();
    });
    req.resume();
  });
}

function traduzirErroMulter(error: unknown, maxCount: number): unknown {
  if (!(error instanceof HttpException)) return error;

  const mensagem = String(error.message);

  // LIMIT_FILE_SIZE do multer ("File too large")
  if (
    error instanceof PayloadTooLargeException &&
    /too large/i.test(mensagem)
  ) {
    return new PayloadTooLargeException(
      'Cada imagem pode ter no máximo 10 MB.',
    );
  }

  if (/too many files|unexpected field/i.test(mensagem)) {
    return new BadRequestException(
      `Envie no máximo ${maxCount} imagens por vez, no campo "files".`,
    );
  }

  if (
    /too many (parts|fields)|field value too long|field name too long/i.test(
      mensagem,
    )
  ) {
    return new BadRequestException('Envio de imagens inválido.');
  }

  return error;
}
