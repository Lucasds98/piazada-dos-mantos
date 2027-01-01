import { Inject, Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

import {
  ORDER_NOTIFICATION_CONFIG,
  type OrderNotificationConfig,
} from '../order-notification.config';

export type PreorderMail = { subject: string; text: string; html: string };

export type PreorderMailResult =
  | { resultado: 'ENVIADO' }
  | {
      /**
       * TEMPORARIA e DEFINITIVA: certamente não saiu. INCERTO: pode ter
       * saído; repetir sozinho poderia duplicar.
       */
      resultado: 'TEMPORARIA' | 'DEFINITIVA' | 'INCERTO';
      erroCodigo: string;
      erro: string;
    };

type SmtpError = { code?: unknown; responseCode?: unknown } | null | undefined;

/** Resposta de recusa do servidor (4xx ou 5xx) ou null. */
const refusal = (error: SmtpError) =>
  typeof error?.responseCode === 'number' && error.responseCode >= 400
    ? error.responseCode
    : null;

/** Recusa: 4xx pede nova tentativa; 5xx é definitiva. */
const refused = (code: number): PreorderMailResult =>
  code < 500
    ? {
        resultado: 'TEMPORARIA',
        erroCodigo: `SMTP_${code}`,
        erro: 'O servidor de e-mail pediu para tentar mais tarde.',
      }
    : {
        resultado: 'DEFINITIVA',
        erroCodigo: `SMTP_${code}`,
        erro: 'O servidor de e-mail recusou o envio. Confira a conta e o endereço configurados.',
      };

/**
 * Envio por SMTP com resultado classificado. O texto original do erro pode
 * conter dados do servidor: nunca é devolvido.
 *
 * O nodemailer usa o mesmo erro para "não conectou" e "caiu depois de
 * entregar a mensagem". Por isso a conexão e o login são testados ANTES, sem
 * enviar nada: falha ali é certeza de que não saiu; depois, só uma recusa
 * explícita do servidor é.
 */
@Injectable()
export class PreorderMailClient {
  constructor(
    @Inject(ORDER_NOTIFICATION_CONFIG)
    private readonly config: OrderNotificationConfig,
  ) {}

  async send(mail: PreorderMail): Promise<PreorderMailResult> {
    const { ativo, email } = this.config;

    // Segunda trava: quem chama já confere
    if (!ativo || !email) {
      return {
        resultado: 'DEFINITIVA',
        erroCodigo: 'DESATIVADO',
        erro: 'O envio está desativado ou incompleto no servidor.',
      };
    }

    const transporter = nodemailer.createTransport({
      host: email.host,
      port: email.port,
      secure: email.secure,
      auth: { user: email.user, pass: email.pass },
      connectionTimeout: email.conexaoMs,
      greetingTimeout: email.conexaoMs,
      dnsTimeout: email.conexaoMs,
      socketTimeout: email.respostaMs,
    });

    try {
      await transporter.verify();
    } catch (error) {
      return this.beforeSending(error as SmtpError);
    }

    try {
      await transporter.sendMail({
        from: `"Piazada dos Mantos" <${email.from}>`,
        to: email.destino,
        ...mail,
      });

      return { resultado: 'ENVIADO' };
    } catch (error) {
      return this.whileSending(error as SmtpError);
    }
  }

  private beforeSending(error: SmtpError): PreorderMailResult {
    const code = refusal(error);

    if (code) return refused(code);

    return {
      resultado: 'TEMPORARIA',
      erroCodigo: 'SMTP_CONEXAO',
      erro: 'Não foi possível conectar ao servidor de e-mail.',
    };
  }

  private whileSending(error: SmtpError): PreorderMailResult {
    // Só etapas em que o servidor respondeu ao comando. Queda de conexão
    // (ECONNECTION, ETIMEDOUT...) fica incerta mesmo trazendo um código.
    const answered = ['EAUTH', 'EENVELOPE', 'EMESSAGE'].includes(
      String(error?.code),
    );
    const code = refusal(error);

    if (answered && code) return refused(code);

    // Envelope inválido é barrado localmente, sem falar com o servidor
    if (error?.code === 'EENVELOPE') {
      return {
        resultado: 'DEFINITIVA',
        erroCodigo: 'SMTP_ENDERECO',
        erro: 'O endereço de remetente ou de destino é inválido.',
      };
    }

    return {
      resultado: 'INCERTO',
      erroCodigo: 'SMTP_INCERTO',
      erro: 'O servidor de e-mail não confirmou o envio.',
    };
  }
}
