import {
  loadOrderNotificationConfig,
  missingOrderNotificationConfig,
} from './order-notification.config';
import { itemsOf, preorderEmail } from './order-notification.content';

const ENV = {
  AVISO_ENCOMENDA_EMAIL_ATIVO: 'true',
  NOTIFICACOES_EMAIL_DESTINO: ' admin@teste.invalid ',
  SMTP_HOST: 'smtp.teste.invalid',
  SMTP_PORT: '587',
  SMTP_USER: 'usuario',
  SMTP_PASS: 'senha-ficticia',
  SMTP_FROM: 'loja@teste.invalid',
};

describe('Configuração', () => {
  it.each([undefined, '', 'false', '1', 'sim'])(
    'desligado por padrão: %p não liga',
    (valor) => {
      expect(
        loadOrderNotificationConfig({
          ...ENV,
          AVISO_ENCOMENDA_EMAIL_ATIVO: valor,
        }).ativo,
      ).toBe(false);
    },
  );

  it('completa: usa o SMTP existente e o destinatário do ambiente', () => {
    expect(missingOrderNotificationConfig(ENV)).toEqual([]);
    expect(loadOrderNotificationConfig(ENV)).toMatchObject({
      ativo: true,
      email: {
        destino: 'admin@teste.invalid',
        host: 'smtp.teste.invalid',
        port: 587,
        secure: false,
      },
    });
  });

  it('faltando algo: devolve só os nomes, nunca os valores', () => {
    const env = {
      ...ENV,
      NOTIFICACOES_EMAIL_DESTINO: 'a@teste.invalid, b@teste.invalid',
      SMTP_PORT: 'abc',
      SMTP_PASS: '',
    };

    expect(loadOrderNotificationConfig(env).email).toBeNull();
    expect(missingOrderNotificationConfig(env)).toEqual([
      'NOTIFICACOES_EMAIL_DESTINO',
      'SMTP_PORT',
      'SMTP_PASS',
    ]);
  });
});

describe('Conteúdo do e-mail', () => {
  const email = (extra: Partial<Parameters<typeof preorderEmail>[0]> = {}) =>
    preorderEmail({
      orderId: 5,
      codigo: 'PZM-1',
      // 31/12 em UTC, ainda dia 30 em São Paulo
      pagoEm: new Date('2026-12-31T02:30:00Z'),
      itens: [
        {
          produto: 'Camisa <b>24/25</b>',
          time: 'Atlético-MG',
          modelo: 'Jogador · Manga curta',
          tamanho: 'G',
          quantidade: 2,
        },
      ],
      frontendUrl: 'https://loja.example/',
      ...extra,
    });

  it('traz pedido, data do pagamento, produto, time, versão, tamanho e quantidade', () => {
    const { subject, text, html } = email();

    expect(subject).toBe('Nova encomenda paga — pedido PZM-1');
    expect(text).toContain('Pedido: PZM-1');
    expect(text).toMatch(/Pagamento confirmado em: 30\/12\/2026,? 23:30/);
    expect(text).toContain(
      '- Produto: Camisa <b>24/25</b> | Time: Atlético-MG | ' +
        'Versão: Jogador · Manga curta | Tamanho: G | Quantidade: 2',
    );
    for (const valor of ['PZM-1', '23:30', 'Atlético-MG', 'Manga curta']) {
      expect(html).toContain(valor);
    }
  });

  it('HTML escapado e link do painel', () => {
    const { html } = email();

    expect(html).toContain('Camisa &lt;b&gt;24/25&lt;/b&gt;');
    expect(html).toContain('href="https://loja.example/admin/orders/5"');
    expect(email({ frontendUrl: undefined }).html).not.toContain('href');
  });

  it('conteúdo inválido é ignorado', () => {
    expect(itemsOf(null)).toEqual([]);
    expect(itemsOf({ itens: [{ produto: 1 }, 'x'] })).toEqual([]);
  });
});
