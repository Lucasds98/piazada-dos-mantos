import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { R2Config, invalidR2Config, loadR2Config } from './storage.config';

export const STORAGE_NAO_CONFIGURADO =
  'Armazenamento de imagens não configurado. O envio de imagens está indisponível.';

export const STORAGE_FALHA_ENVIO =
  'Não foi possível enviar as imagens agora. Nenhuma imagem foi alterada; tente novamente.';

/** Cache longo: cada objeto tem chave única e nunca é sobrescrito. */
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** Resumo do erro do SDK para log (sem credenciais, cabeçalhos ou corpo). */
function resumoErro(error: unknown): string {
  const erro = error as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const status = erro?.$metadata?.httpStatusCode;

  return [erro?.name ?? 'Erro', status ? `HTTP ${status}` : null]
    .filter(Boolean)
    .join(' ');
}

/**
 * Objetos de imagem no Cloudflare R2 (API S3). A configuração é lida e
 * validada no primeiro uso; sem ela, qualquer operação responde 503 e o
 * restante da API segue funcionando. Não grava nada em disco local.
 */
@Injectable()
export class ImageStorageService {
  private readonly logger = new Logger(ImageStorageService.name);
  private config: R2Config | null | undefined;
  private client: S3Client | null = null;

  /** Lança 503 se o R2 não estiver configurado. */
  assertConfigured(): R2Config {
    if (this.config === undefined) {
      this.config = loadR2Config();

      if (!this.config) {
        this.logger.warn(
          `Armazenamento de imagens (R2) desativado: configure ${invalidR2Config().join(', ')}.`,
        );
      }
    }

    if (!this.config) {
      throw new ServiceUnavailableException(STORAGE_NAO_CONFIGURADO);
    }

    return this.config;
  }

  /** URL pública do objeto (prefixo R2_PUBLIC_URL + chave). */
  publicUrlFor(key: string): string {
    return `${this.assertConfigured().publicUrl}/${key}`;
  }

  /**
   * Chave do objeto quando a URL pertence a este bucket; null para
   * qualquer outra (caminhos antigos /images, outros domínios). Nunca lança:
   * sem configuração, nenhuma URL é considerada gerenciada.
   */
  keyFromUrl(url: string | null | undefined): string | null {
    let config: R2Config;

    try {
      config = this.assertConfigured();
    } catch {
      return null;
    }

    const prefixo = `${config.publicUrl}/`;

    if (!url || !url.startsWith(prefixo)) return null;

    const key = url.slice(prefixo.length);

    // Só chaves geradas por esta aplicação (sem "..", query ou hash)
    if (
      !/^[a-z0-9-]+(\/[a-z0-9-]+)*\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key)
    ) {
      return null;
    }

    return key;
  }

  async putObject(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<string> {
    const config = this.assertConfigured();

    try {
      await this.getClient(config).send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: body.length,
          CacheControl: CACHE_CONTROL,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Falha ao enviar imagem ao R2 (${key}): ${resumoErro(error)}.`,
      );
      throw new ServiceUnavailableException(STORAGE_FALHA_ENVIO);
    }

    return `${config.publicUrl}/${key}`;
  }

  /** Remove o objeto. Lança em caso de falha (quem chama decide o que fazer). */
  async deleteObject(key: string): Promise<void> {
    const config = this.assertConfigured();

    try {
      await this.getClient(config).send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
      );
    } catch (error) {
      throw new Error(`R2: ${resumoErro(error)}`);
    }
  }

  private getClient(config: R2Config): S3Client {
    if (!this.client) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: config.endpoint,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        // Checksums só quando a operação exige (compatibilidade com o R2)
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
    }

    return this.client;
  }
}
