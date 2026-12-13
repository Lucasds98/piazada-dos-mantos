import { Injectable, InternalServerErrorException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private transporter: nodemailer.Transporter;

  // Configuração lida do ambiente; nunca registrar credenciais em log
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  async sendResetPasswordEmail(
    email: string,
    nome: string,
    token: string,
  ): Promise<void> {
    const url = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    try {
      await this.transporter.sendMail({
        from: `"Piazada dos Mantos" <${process.env.SMTP_FROM}>`,
        to: email,
        subject: 'Recuperação de senha',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">
            <h2>Olá, ${nome}!</h2>

            <p>
              Recebemos uma solicitação para redefinir sua senha.
            </p>

            <p>
              Clique no botão abaixo para criar uma nova senha:
            </p>

            <p style="margin:30px 0">
              <a
                href="${url}"
                style="
                  background:#0d6efd;
                  color:#fff;
                  padding:14px 24px;
                  text-decoration:none;
                  border-radius:8px;
                  display:inline-block;
                "
              >
                Redefinir senha
              </a>
            </p>

            <p>
              Caso você não tenha solicitado esta alteração,
              basta ignorar este e-mail.
            </p>

            <hr>

            <small>
              Este link expira em 30 minutos.
            </small>
          </div>
        `,
      });
    } catch (error) {
      console.error(error);

      throw new InternalServerErrorException('Erro ao enviar e-mail.');
    }
  }

  /**
   * Nova etapa do acompanhamento do pedido. Lança erro se o envio falhar;
   * quem chama decide (o acompanhamento não depende do e-mail).
   */
  async sendOrderTrackingEmail(params: {
    email: string;
    nome: string;
    orderId: number;
    codigoPedido: string;
    codigoAcompanhamento: string | null;
    rotulo: string;
    frase: string;
    observacao: string | null;
  }): Promise<void> {
    const escape = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    // Só com a URL do frontend configurada (rota /pedidos/:id existe)
    const url = process.env.FRONTEND_URL
      ? `${process.env.FRONTEND_URL.replace(/\/$/, '')}/pedidos/${params.orderId}`
      : null;

    await this.transporter.sendMail({
      from: `"Piazada dos Mantos" <${process.env.SMTP_FROM}>`,
      to: params.email,
      subject: `${params.frase} — pedido ${params.codigoPedido}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">
          <h2>Olá, ${escape(params.nome)}!</h2>

          <p style="font-size:18px"><strong>${escape(params.frase)}</strong></p>

          <p>
            Etapa atual: <strong>${escape(params.rotulo)}</strong><br>
            Pedido: <strong>${escape(params.codigoPedido)}</strong>${
              params.codigoAcompanhamento
                ? `<br>Código de acompanhamento: <strong>${escape(params.codigoAcompanhamento)}</strong>`
                : ''
            }
          </p>
${
  params.observacao
    ? `
          <blockquote style="margin:20px 0;padding:12px 16px;border-left:4px solid #d61f26;background:#f6f6f6">
            ${escape(params.observacao)}
          </blockquote>`
    : ''
}${
        url
          ? `
          <p style="margin:30px 0">
            <a
              href="${url}"
              style="
                background:#d61f26;
                color:#fff;
                padding:14px 24px;
                text-decoration:none;
                border-radius:8px;
                display:inline-block;
              "
            >
              Acompanhar pedido
            </a>
          </p>`
          : ''
      }
        </div>
      `,
    });
  }
}
