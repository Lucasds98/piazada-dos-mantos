import { randomUUID } from 'crypto';

import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { ImageStorageService } from './image-storage.service';
import {
  UploadedImageFile,
  processImage,
  validateImageFiles,
} from './image-upload.rules';

export interface UploadImagesOptions {
  /** Pasta da chave no bucket, ex.: variantes/12/imagens */
  prefix: string;
  maxCount: number;
  /** Mensagem quando nenhum arquivo foi enviado */
  vazio: string;
}

/**
 * Upload de imagens para o R2 com consistência:
 *  1. valida o lote inteiro (nada é enviado se algum arquivo for inválido);
 *  2. processa e envia um arquivo por vez, com chave única;
 *  3. se algo falhar no meio, remove o que já tinha sido enviado.
 * Quem chama grava as referências no banco e, só depois do commit, chama
 * `deleteUnreferenced` para as imagens substituídas.
 */
@Injectable()
export class ImageUploadService {
  private readonly logger = new Logger(ImageUploadService.name);

  constructor(
    private readonly storage: ImageStorageService,
    private readonly prisma: PrismaService,
  ) {}

  /** 503 antes de ler qualquer arquivo quando o R2 não está configurado. */
  assertAvailable(): void {
    this.storage.assertConfigured();
  }

  /** Envia o lote e devolve as URLs públicas, na ordem recebida. */
  async uploadAll(
    files: UploadedImageFile[] | undefined,
    options: UploadImagesOptions,
  ): Promise<string[]> {
    this.storage.assertConfigured();

    const validadas = await validateImageFiles(files, options);
    const enviadas: string[] = [];

    try {
      for (const imagem of validadas) {
        const processada = await processImage(imagem);
        const key = `${options.prefix}/${randomUUID()}.${processada.extension}`;

        enviadas.push(
          await this.storage.putObject(
            key,
            processada.body,
            processada.contentType,
          ),
        );
      }
    } catch (error) {
      await this.discard(enviadas);
      throw error;
    }

    return enviadas;
  }

  /**
   * Remove objetos recém-enviados que não chegaram a ser gravados no banco
   * (falha no meio do lote ou na transação). Falhas só geram log.
   */
  async discard(urls: string[]): Promise<void> {
    for (const url of urls) {
      const key = this.storage.keyFromUrl(url);

      if (!key) continue;

      try {
        await this.storage.deleteObject(key);
      } catch (error) {
        this.logger.warn(
          `Objeto não removido após falha no upload (${key}): ${(error as Error).message}. Remova manualmente no bucket.`,
        );
      }
    }
  }

  /**
   * Remove do R2 as imagens que deixaram de ser usadas. Mantém qualquer URL
   * ainda referenciada por imagem/foto de variante ou por item de pedido
   * (histórico) e ignora caminhos que não pertencem ao bucket (ex.: /images
   * antigos). Chamar só depois do commit; falhas só geram log operacional.
   */
  async deleteUnreferenced(
    urls: (string | null | undefined)[],
  ): Promise<{ removidas: number; mantidas: number; falhas: number }> {
    const resultado = { removidas: 0, mantidas: 0, falhas: 0 };

    for (const url of [...new Set(urls)]) {
      const key = this.storage.keyFromUrl(url);

      if (!url || !key) continue;

      if (await this.isReferenced(url)) {
        resultado.mantidas++;
        continue;
      }

      try {
        await this.storage.deleteObject(key);
        resultado.removidas++;
      } catch (error) {
        resultado.falhas++;
        this.logger.warn(
          `Imagem antiga não removida do R2 (${key}): ${(error as Error).message}. A troca foi mantida; remova manualmente no bucket.`,
        );
      }
    }

    return resultado;
  }

  private async isReferenced(url: string): Promise<boolean> {
    const [imagens, fotos, pedidos] = await Promise.all([
      this.prisma.variantImage.count({ where: { url } }),
      this.prisma.productVariantPhoto.count({ where: { url } }),
      this.prisma.orderItem.count({ where: { imagem: url } }),
    ]);

    return imagens + fotos + pedidos > 0;
  }
}
