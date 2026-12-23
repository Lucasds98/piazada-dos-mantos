import {
  Controller,
  INestApplication,
  Logger,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as http from 'http';
import { AddressInfo, Socket, connect } from 'net';
import sharp from 'sharp';

// Cliente S3 simulado: nenhum upload real
const send = jest.fn<Promise<unknown>, [unknown]>();

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send })),
  PutObjectCommand: jest.fn(),
  DeleteObjectCommand: jest.fn(),
}));

import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';

import {
  IMAGE_MAX_BODY_BYTES,
  ImageFilesInterceptor,
} from './image-files.interceptor';
import type { UploadedImageFile } from './image-upload.rules';
import { ImageUploadService } from './image-upload.service';
import { R2_ENV_VARS } from './storage.config';
import { StorageModule } from './storage.module';

const ENV_R2 = {
  R2_ACCOUNT_ID: 'abc123def456abc123def456abc123de',
  R2_ACCESS_KEY_ID: 'chave-de-acesso-teste',
  R2_SECRET_ACCESS_KEY: 'segredo-super-secreto-teste',
  R2_BUCKET_NAME: 'piazada-imagens',
  R2_PUBLIC_URL: 'https://img.exemplo.com',
};

/** Destino do req.pipe (o busboy), visto só pelo write. */
type Destino = { write: (chunk: Buffer, ...resto: unknown[]) => boolean };

const MB = 1024 * 1024;
const BOUNDARY = 'limite-teste-0123456789';
/** Um pedaço de leitura do socket (o que pode passar no instante do corte). */
const UM_PEDACO = 64 * 1024;
/** Buffers do TCP entre cliente e servidor no loopback (medido: poucos MB). */
const FOLGA_TCP = 16 * MB;

// Início de um JPEG: cada arquivo é "válido" para o multer (até 10 MB)
const JPEG_INICIO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

@Controller('teste')
class UploadTesteController {
  constructor(private readonly imageUpload: ImageUploadService) {}

  // Mesmo limite de quantidade das fotos de versão (10)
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

/** Partes do multipart: n arquivos de `tamanho` bytes, em pedaços de 64 KB. */
function* partesMultipart(arquivos: number, tamanho: number) {
  const pedaco = Buffer.alloc(64 * 1024);

  for (let i = 0; i < arquivos; i++) {
    yield Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="files"; filename="f${i}.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
    );
    yield JPEG_INICIO;

    for (let enviado = JPEG_INICIO.length; enviado < tamanho;) {
      const parte = pedaco.subarray(
        0,
        Math.min(pedaco.length, tamanho - enviado),
      );
      enviado += parte.length;
      yield parte;
    }

    yield Buffer.from('\r\n');
  }

  yield Buffer.from(`--${BOUNDARY}--\r\n`);
}

interface Resultado {
  status: number | null;
  corpo: string;
  /** Bytes do corpo que o cliente tinha enviado quando a resposta chegou */
  enviadosAteResposta: number;
  /** A conexão foi derrubada (RST) antes de uma resposta completa */
  resetada: boolean;
}

/** Resposta HTTP completa (cabeçalhos + corpo pelo Content-Length)? */
function respostaCompleta(texto: string): boolean {
  const fimCabecalhos = texto.indexOf('\r\n\r\n');
  if (fimCabecalhos < 0) return false;
  const tamanho = /\r\ncontent-length: *(\d+)/i.exec(
    texto.slice(0, fimCabecalhos),
  );
  const corpo = Buffer.byteLength(texto.slice(fimCabecalhos + 4), 'latin1');
  return !tamanho || corpo >= Number(tamanho[1]);
}

/**
 * Envia por um socket TCP cru (o supertest sempre calcula o Content-Length).
 * Respeita a contrapressão, para de escrever quando a resposta começa a
 * chegar e termina quando ela está completa (ou a conexão cai).
 */
function enviarCru(
  porta: number,
  cabecalhos: string,
  corpo: Iterable<Buffer>,
  { chunked }: { chunked: boolean },
): Promise<Resultado> {
  return new Promise((resolve) => {
    const socket: Socket = connect(porta, '127.0.0.1');
    let resposta = '';
    let encerrado = false;
    let enviados = 0;
    let enviadosAteResposta = -1;

    const terminar = (resetada: boolean) => {
      if (encerrado) return;
      encerrado = true;
      socket.destroy();
      const status = /^HTTP\/1\.1 (\d{3})/.exec(resposta);
      resolve({
        status: status ? Number(status[1]) : null,
        corpo: Buffer.from(
          resposta.split('\r\n\r\n').slice(1).join('\r\n\r\n'),
          'latin1',
        ).toString('utf8'),
        enviadosAteResposta:
          enviadosAteResposta < 0 ? enviados : enviadosAteResposta,
        resetada,
      });
    };

    socket.on('data', (dados: Buffer) => {
      if (enviadosAteResposta < 0) enviadosAteResposta = enviados;
      resposta += dados.toString('latin1');
      if (respostaCompleta(resposta)) terminar(false);
    });
    socket.on('error', () => terminar(true));
    socket.on('close', () => terminar(!respostaCompleta(resposta)));

    const escreverCru = (dados: Buffer | string): Promise<void> =>
      new Promise((ok) => {
        if (encerrado || socket.destroyed) return ok();
        if (socket.write(dados)) return ok();
        socket.once('drain', ok);
        socket.once('close', ok);
      });

    socket.once('connect', () => {
      void (async () => {
        await escreverCru(cabecalhos);

        for (const parte of corpo) {
          // A resposta começou a chegar: o cliente para de enviar
          if (encerrado || resposta) break;
          enviados += parte.length;
          await escreverCru(
            chunked
              ? Buffer.concat([
                  Buffer.from(`${parte.length.toString(16)}\r\n`),
                  parte,
                  Buffer.from('\r\n'),
                ])
              : parte,
          );
        }

        if (chunked && !encerrado && !resposta) {
          await escreverCru('0\r\n\r\n');
        }
        // Sem resposta 10 s depois do envio: encerra
        setTimeout(() => terminar(true), 10_000).unref();
      })();
    });
  });
}

function cabecalhos(extra: string): string {
  return (
    'POST /teste/fotos HTTP/1.1\r\n' +
    'Host: 127.0.0.1\r\n' +
    `Content-Type: multipart/form-data; boundary=${BOUNDARY}\r\n` +
    extra +
    '\r\n'
  );
}

describe('ImageFilesInterceptor — limite total durante a leitura (socket real)', () => {
  const envOriginal = { ...process.env };
  let app: INestApplication;
  let porta: number;
  /**
   * Sonda: bytes do corpo entregues ao parser do multer (destino do
   * req.pipe, o busboy). É o que pode virar arquivo em memória.
   */
  let entregueAoMulter: number;
  const medicoes: string[] = [];
  const medir = (caso: string, r: Resultado) =>
    medicoes.push(
      `${caso}: status=${r.status} resetada=${r.resetada} cliente_enviou_ate_resposta=${(r.enviadosAteResposta / MB).toFixed(2)} MB entregue_ao_multer=${(entregueAoMulter / MB).toFixed(2)} MB`,
    );

  beforeAll(async () => {
    for (const nome of R2_ENV_VARS) delete process.env[nome];
    Object.assign(process.env, ENV_R2);

    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, StorageModule],
      controllers: [UploadTesteController],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.use((req: http.IncomingMessage, _res: unknown, next: () => void) => {
      const pipeOriginal = req.pipe.bind(req) as <T extends Destino>(
        destino: T,
        opcoes?: { end?: boolean },
      ) => T;

      req.pipe = <T extends NodeJS.WritableStream>(
        destino: T,
        opcoes?: { end?: boolean },
      ): T => {
        const alvo = destino as unknown as Destino;
        const escrever = alvo.write.bind(alvo) as Destino['write'];

        alvo.write = (chunk, ...resto) => {
          entregueAoMulter += chunk.length;
          return escrever(chunk, ...resto);
        };

        return pipeOriginal(alvo, opcoes) as unknown as T;
      };
      next();
    });
    await app.listen(0, '127.0.0.1');

    const server = app.getHttpServer() as http.Server;
    porta = (server.address() as AddressInfo).port;
  });

  beforeEach(() => {
    entregueAoMulter = 0;
    send.mockReset();
    send.mockResolvedValue({});
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    process.stdout.write(`\nMEDIÇÕES\n${medicoes.join('\n')}\n`);
    await app.close();
    process.env = { ...envOriginal };
  });

  it('o limite de leitura é 30 MB + 1 MB de folga do multipart', () => {
    expect(IMAGE_MAX_BODY_BYTES).toBe(31 * MB);
  });

  it('Transfer-Encoding: chunked (sem Content-Length): 413 no limite, durante a leitura', async () => {
    // 10 arquivos de 9 MB (cada um dentro do limite) = 90 MB oferecidos
    const resultado = await enviarCru(
      porta,
      cabecalhos('Transfer-Encoding: chunked\r\n'),
      partesMultipart(10, 9 * MB),
      { chunked: true },
    );
    medir('chunked 10 × 9 MB', resultado);

    expect(resultado.status).toBe(413);
    expect(resultado.resetada).toBe(false);
    expect(resultado.corpo).toContain('no máximo 30 MB no total');
    // O parser do multer recebeu no máximo o limite (+ o pedaço do corte)
    expect(entregueAoMulter).toBeLessThanOrEqual(
      IMAGE_MAX_BODY_BYTES + UM_PEDACO,
    );
    // A recusa chegou com o cliente perto do limite, não no fim dos 90 MB
    expect(resultado.enviadosAteResposta).toBeLessThan(
      IMAGE_MAX_BODY_BYTES + FOLGA_TCP,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('vários arquivos válidos individualmente somando mais de 30 MB (chunked): 413', async () => {
    // 4 × 8 MB = 32 MB, cada um abaixo dos 10 MB por arquivo
    const resultado = await enviarCru(
      porta,
      cabecalhos('Transfer-Encoding: chunked\r\n'),
      partesMultipart(4, 8 * MB),
      { chunked: true },
    );
    medir('chunked 4 × 8 MB', resultado);

    expect(resultado.status).toBe(413);
    expect(entregueAoMulter).toBeLessThanOrEqual(
      IMAGE_MAX_BODY_BYTES + UM_PEDACO,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('cliente envia mais do que declarou: o corpo termina no Content-Length declarado', async () => {
    // Declara 2 MB e tenta mandar 40 MB
    const resultado = await enviarCru(
      porta,
      cabecalhos(`Content-Length: ${2 * MB}\r\n`),
      partesMultipart(5, 8 * MB),
      { chunked: false },
    );
    medir('Content-Length 2 MB, envia 40 MB', resultado);

    // O Node entrega só os 2 MB declarados; o excedente é lido como lixo de
    // protocolo (próxima "requisição") e a conexão é encerrada. O cliente
    // recebe 400 (multipart incompleto) ou a conexão cai.
    expect([400, null]).toContain(resultado.status);
    expect(entregueAoMulter).toBeLessThanOrEqual(2 * MB);
    expect(send).not.toHaveBeenCalled();
  });

  it('sem Content-Length e sem Transfer-Encoding: corpo vazio (HTTP/1.1), nada vira arquivo', async () => {
    const resultado = await enviarCru(
      porta,
      cabecalhos(''),
      partesMultipart(5, 8 * MB),
      { chunked: false },
    );
    medir('sem Content-Length/Transfer-Encoding', resultado);

    expect([400, null]).toContain(resultado.status);
    expect(entregueAoMulter).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('Content-Length declarado acima do limite: 413 sem entregar nada ao multer', async () => {
    const resultado = await enviarCru(
      porta,
      cabecalhos(`Content-Length: ${90 * MB}\r\n`),
      partesMultipart(10, 9 * MB),
      { chunked: false },
    );
    medir('Content-Length 90 MB', resultado);

    expect(resultado.status).toBe(413);
    expect(resultado.resetada).toBe(false);
    expect(entregueAoMulter).toBe(0);
    expect(resultado.enviadosAteResposta).toBeLessThan(FOLGA_TCP);
    expect(send).not.toHaveBeenCalled();
  });

  it('envio chunked dentro do limite continua funcionando', async () => {
    const jpeg = await sharp({
      create: { width: 8, height: 8, channels: 3, background: '#224466' },
    })
      .jpeg()
      .toBuffer();
    const corpo = [
      Buffer.from(
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="files"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      jpeg,
      Buffer.from(`\r\n--${BOUNDARY}--\r\n`),
    ];

    const resultado = await enviarCru(
      porta,
      cabecalhos('Transfer-Encoding: chunked\r\n'),
      corpo,
      { chunked: true },
    );

    expect(resultado.status).toBe(201);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
