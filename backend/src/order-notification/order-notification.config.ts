/**
 * Aviso de encomenda paga por e-mail ao administrador (somente backend).
 *
 * AVISO_ENCOMENDA_EMAIL_ATIVO é a chave geral: DESLIGADA por padrão. Só
 * "true" liga; desligada, nenhum aviso é registrado nem enviado.
 *
 * Usa o mesmo SMTP dos demais e-mails. Só os NOMES das variáveis que faltam
 * vão para o log, nunca os valores.
 */
export interface OrderNotificationEmailConfig {
  destino: string;
  from: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  /** Limite para conectar e receber a saudação do servidor */
  conexaoMs: number;
  /** Limite sem resposta do servidor em cada etapa */
  respostaMs: number;
}

export interface OrderNotificationConfig {
  ativo: boolean;
  /** null = configuração incompleta: os avisos esperam em "pendente" */
  email: OrderNotificationEmailConfig | null;
}

export const ORDER_NOTIFICATION_CONFIG = Symbol('ORDER_NOTIFICATION_CONFIG');

const CONEXAO_MS = 15 * 1000;
const RESPOSTA_MS = 60 * 1000;

type Env = Record<string, string | undefined>;

const text = (value?: string) => (value ?? '').trim();

/** Um único endereço: com vários, parte poderia receber e parte falhar. */
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

const RULES: readonly (readonly [string, (value: string) => boolean])[] = [
  ['NOTIFICACOES_EMAIL_DESTINO', (value) => EMAIL.test(value)],
  ['SMTP_HOST', Boolean],
  ['SMTP_PORT', (value) => /^\d{1,5}$/.test(value) && Number(value) > 0],
  ['SMTP_USER', Boolean],
  ['SMTP_PASS', Boolean],
  ['SMTP_FROM', Boolean],
];

/** Nomes das variáveis ausentes ou inválidas (nunca os valores). */
export function missingOrderNotificationConfig(env: Env = process.env) {
  return RULES.filter(([name, valid]) => !valid(text(env[name]))).map(
    ([name]) => name,
  );
}

export function loadOrderNotificationConfig(
  env: Env = process.env,
): OrderNotificationConfig {
  return {
    ativo: text(env.AVISO_ENCOMENDA_EMAIL_ATIVO).toLowerCase() === 'true',
    email:
      missingOrderNotificationConfig(env).length > 0
        ? null
        : {
            destino: text(env.NOTIFICACOES_EMAIL_DESTINO),
            from: text(env.SMTP_FROM),
            host: text(env.SMTP_HOST),
            port: Number(text(env.SMTP_PORT)),
            secure: text(env.SMTP_SECURE) === 'true',
            user: text(env.SMTP_USER),
            // Sem trim: espaços podem fazer parte da senha
            pass: env.SMTP_PASS ?? '',
            conexaoMs: CONEXAO_MS,
            respostaMs: RESPOSTA_MS,
          },
  };
}
