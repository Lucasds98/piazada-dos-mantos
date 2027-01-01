import { AddressInfo, Server, Socket, createServer } from 'node:net';

import { OrderNotificationConfig } from '../order-notification.config';
import { TEST_CONFIG } from '../order-notification.test-utils';

import { PreorderMailClient } from './preorder-mail.client';

const MAIL = { subject: 'assunto', text: 'texto', html: '<p>texto</p>' };

type Etapa = 'CONEXAO' | 'AUTH' | 'MAIL' | 'RCPT' | 'DATA' | 'FIM';
type Acao = string;

/**
 * Servidor SMTP local com o nodemailer REAL. `acoes` troca a resposta de uma
 * etapa: um código, "cai" (fecha a conexão) ou "trava" (não responde).
 */
function smtp(acoes: Partial<Record<Etapa, Acao>> = {}) {
  const recebidas: string[] = [];
  const sockets = new Set<Socket>();
  let conexoes = 0;
  const server: Server = createServer((socket) => {
    conexoes += 1;
    sockets.add(socket);
    socket.on('error', () => {});

    const responde = (etapa: Etapa, padrao: string) => {
      const acao = acoes[etapa] ?? padrao;

      if (acao === 'cai') socket.destroy();
      else if (acao !== 'trava') socket.write(`${acao}\r\n`);
    };
    let buffer = '';
    let corpo: string | null = null;

    responde('CONEXAO', '220 teste');
    socket.on('data', (data) => {
      buffer += data.toString();

      for (let i = buffer.indexOf('\r\n'); i >= 0; i = buffer.indexOf('\r\n')) {
        const linha = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);

        if (corpo !== null) {
          if (linha !== '.') {
            corpo += `${linha}\n`;
            continue;
          }
          recebidas.push(corpo);
          corpo = null;
          responde('FIM', '250 ok');
          continue;
        }

        const comando = linha.slice(0, 4).toUpperCase();

        if (comando === 'EHLO') socket.write('250-teste\r\n250 AUTH PLAIN\r\n');
        else if (comando === 'AUTH') responde('AUTH', '235 ok');
        else if (comando === 'MAIL') responde('MAIL', '250 ok');
        else if (comando === 'RCPT') responde('RCPT', '250 ok');
        else if (comando === 'DATA') {
          if (!acoes.DATA) corpo = '';
          responde('DATA', '354 envie');
        } else socket.end('221 fim\r\n');
      }
    });
  });

  return {
    recebidas,
    conexoes: () => conexoes,
    listen: () =>
      new Promise<number>((resolve) =>
        server.listen(0, '127.0.0.1', () =>
          resolve((server.address() as AddressInfo).port),
        ),
      ),
    close: () =>
      new Promise<void>((resolve) => {
        sockets.forEach((socket) => socket.destroy());
        server.close(() => resolve());
      }),
  };
}

const client = (port: number, config: Partial<OrderNotificationConfig> = {}) =>
  new PreorderMailClient({
    ativo: true,
    email: {
      ...TEST_CONFIG.email!,
      port,
      conexaoMs: 300,
      respostaMs: 300,
    },
    ...config,
  });

describe('PreorderMailClient (SMTP local)', () => {
  let server: ReturnType<typeof smtp> | undefined;

  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  async function send(acoes?: Parameters<typeof smtp>[0]) {
    server = smtp(acoes);

    return client(await server.listen()).send(MAIL);
  }

  it('aceito pelo servidor: enviado uma vez, só para o administrador', async () => {
    await expect(send()).resolves.toEqual({ resultado: 'ENVIADO' });

    expect(server?.recebidas).toHaveLength(1);
    expect(server?.recebidas[0]).toMatch(/^To: admin@teste\.invalid$/m);
  });

  it('servidor fora do ar: temporária', async () => {
    server = smtp();
    const port = await server.listen();
    await server.close();
    server = undefined;

    await expect(client(port).send(MAIL)).resolves.toMatchObject({
      resultado: 'TEMPORARIA',
      erroCodigo: 'SMTP_CONEXAO',
    });
  });

  it.each<[string, Parameters<typeof smtp>[0], string, string]>([
    ['sem saudação', { CONEXAO: 'trava' }, 'TEMPORARIA', 'SMTP_CONEXAO'],
    ['cai ao conectar', { CONEXAO: 'cai' }, 'TEMPORARIA', 'SMTP_CONEXAO'],
    ['ocupado', { CONEXAO: '421 ocupado' }, 'TEMPORARIA', 'SMTP_421'],
    ['login temporário', { AUTH: '454 depois' }, 'TEMPORARIA', 'SMTP_454'],
    ['login recusado', { AUTH: '535 senha' }, 'DEFINITIVA', 'SMTP_535'],
    ['remetente recusado', { MAIL: '550 não' }, 'DEFINITIVA', 'SMTP_550'],
    ['caixa ocupada', { RCPT: '450 depois' }, 'TEMPORARIA', 'SMTP_450'],
    ['sem caixa', { RCPT: '550 não existe' }, 'DEFINITIVA', 'SMTP_550'],
    ['recusa do DATA', { DATA: '451 depois' }, 'TEMPORARIA', 'SMTP_451'],
    ['recusa após o corpo', { FIM: '452 cheio' }, 'TEMPORARIA', 'SMTP_452'],
    ['spam', { FIM: '554 spam' }, 'DEFINITIVA', 'SMTP_554'],
  ])('%s → certamente não saiu', async (_nome, acoes, resultado, codigo) => {
    await expect(send(acoes)).resolves.toMatchObject({
      resultado,
      erroCodigo: codigo,
    });
  });

  // O servidor já tem a mensagem inteira: repetir poderia duplicar
  it.each<Acao>(['cai', 'trava'])(
    'mensagem entregue e a confirmação não chega (%s): incerto',
    async (acao) => {
      await expect(send({ FIM: acao })).resolves.toMatchObject({
        resultado: 'INCERTO',
        erroCodigo: 'SMTP_INCERTO',
      });
      expect(server?.recebidas).toHaveLength(1);
    },
  );

  it('o texto do servidor nunca é devolvido', async () => {
    const resultado = await send({ RCPT: '550 conta interna-123' });

    expect(JSON.stringify(resultado)).not.toContain('interna-123');
  });

  it.each([
    ['desligado', { ativo: false }],
    ['sem configuração', { email: null }],
  ])('%s: nunca conecta', async (_nome, config) => {
    server = smtp();
    const port = await server.listen();

    await expect(client(port, config).send(MAIL)).resolves.toMatchObject({
      erroCodigo: 'DESATIVADO',
    });
    expect(server.conexoes()).toBe(0);
  });
});
