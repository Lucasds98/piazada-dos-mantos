import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  CancellationReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { canChangeStatus } from '../../order/order-status.rules';
import { RegisterOrderNotificationService } from '../../order-notification/services/register-order-notification.service';
import { PrismaService } from '../../prisma/prisma.service';
import { toCents } from '../infinitepay/infinitepay.amount';
import {
  InfinitePayClient,
  PaymentCheckResult,
} from '../infinitepay/infinitepay.client';
import { INFINITEPAY_GATEWAY } from '../infinitepay/infinitepay.config';

/** Identificadores aceitos (UUID, slug): sem espaços nem caracteres de controle. */
const IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;

export const INFINITEPAY_ACTOR = 'InfinitePay';

/** reverificacao: aviso já recebido, conferido de novo antes de expirar/cancelar. */
export type PaymentOrigin = 'webhook' | 'retorno' | 'reverificacao';

export interface PaymentNotice {
  orderNsu: string;
  transactionNsu: string;
  slug: string;
  /** receipt_url do webhook (informativo; não confirma nada) */
  receiptUrl?: string | null;
}

export type PaymentVerification =
  | 'CONFIRMADO'
  | 'JA_CONFIRMADO'
  | 'NAO_CONFIRMADO'
  | 'VALOR_DIVERGENTE'
  | 'PAGO_EM_PEDIDO_CANCELADO'
  | 'PAGAMENTO_EXTRA'
  | 'CONFIRMACAO_REVOGADA';

/** Aviso recebido (webhook ou retorno): identificadores para conferir depois. */
export type PaymentNoticeRecord = {
  transactionNsu: string;
  slug: string;
  recebidoEm: string;
};

/** Avisos guardados por pagamento (os mais recentes). */
const MAX_AVISOS = 5;

type GatewayPayload = {
  gateway: string;
  origem: PaymentOrigin;
  verificadoEm: string;
  captureMethod: string | null;
  installments: number | null;
  amount: number | null;
  paidAmount: number | null;
  alertas: string[];
  avisos: PaymentNoticeRecord[];
};

export const noticeKey = (notice: { transactionNsu: string; slug: string }) =>
  `${notice.transactionNsu}:${notice.slug}`;

const CAPTURE_METHODS: Record<string, PaymentMethod> = {
  pix: PaymentMethod.PIX,
  credit_card: PaymentMethod.CREDIT_CARD,
};

const CAPTURE_LABELS: Record<string, string> = {
  pix: 'Pix',
  credit_card: 'cartão de crédito',
};

/**
 * Confirmação de pagamento da InfinitePay. O webhook não tem assinatura e o
 * retorno do navegador não é confiável: os dois só informam identificadores.
 * O pagamento só é confirmado quando o payment_check, consultado pelo
 * servidor, devolve success e paid = true e o valor original (amount, em
 * centavos) é exatamente o total do pedido. paid_amount pode ser maior
 * (juros de parcelamento) e é apenas registrado.
 *
 * Idempotente: tudo roda com o pedido travado (FOR UPDATE, o mesmo lock do
 * cancelamento da E7.6) e cada alerta é registrado uma única vez.
 *
 * Todo aviso (webhook/retorno) é REGISTRADO, com o pedido travado, antes da
 * consulta à InfinitePay: a expiração automática e o cancelamento pelo
 * cliente veem que há uma confirmação pendente e a conferem antes de agir
 * (inclusive quando a InfinitePay está fora do ar).
 * Pedido cancelado nunca avança: o pagamento é registrado e o caso fica
 * sinalizado no histórico para tratamento manual (estorno no app/Conta Web).
 */
@Injectable()
export class ConfirmPaymentService {
  private readonly logger = new Logger(ConfirmPaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly infinitePay: InfinitePayClient,
    private readonly notifications: RegisterOrderNotificationService,
  ) {}

  static isIdentifier(value: unknown): value is string {
    return typeof value === 'string' && IDENTIFIER.test(value);
  }

  async verify(
    notice: PaymentNotice,
    origem: PaymentOrigin,
  ): Promise<{ resultado: PaymentVerification; orderId: number }> {
    // Configuração ausente → 503 (o webhook será reenviado)
    void this.infinitePay.settings;

    const { orderNsu, transactionNsu, slug } = notice;

    if (
      !ConfirmPaymentService.isIdentifier(orderNsu) ||
      !ConfirmPaymentService.isIdentifier(transactionNsu) ||
      !ConfirmPaymentService.isIdentifier(slug)
    ) {
      throw new BadRequestException('Dados de pagamento inválidos.');
    }

    const payment = await this.prisma.payment.findUnique({
      where: { gatewayOrderNsu: orderNsu },
      select: { id: true, orderId: true, status: true, transactionId: true },
    });

    if (!payment) {
      throw new NotFoundException('Pagamento não encontrado.');
    }

    // Retorno do cliente com pagamento já confirmado: nada a consultar
    if (
      origem === 'retorno' &&
      payment.status === PaymentStatus.PAID &&
      payment.transactionId === transactionNsu
    ) {
      return { resultado: 'JA_CONFIRMADO', orderId: payment.orderId };
    }

    if (origem !== 'reverificacao') {
      await this.recordNotice(payment.orderId, payment.id, notice);
    }

    const check = await this.infinitePay.paymentCheck({
      orderNsu,
      transactionNsu,
      slug,
    });

    const resultado = await this.prisma.$transaction((tx) =>
      this.apply(tx, payment.id, notice, origem, check),
    );

    this.logger.log(
      `Pagamento ${payment.id} (pedido ${payment.orderId}, ${origem}): ${resultado}.`,
    );

    return { resultado, orderId: payment.orderId };
  }

  private async apply(
    tx: Prisma.TransactionClient,
    paymentId: number,
    notice: PaymentNotice,
    origem: PaymentOrigin,
    check: PaymentCheckResult,
  ): Promise<PaymentVerification> {
    const { orderId } = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
      select: { orderId: true },
    });

    // Mesmo lock do cancelamento e das alterações de status
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`,
    );

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
        total: true,
        motivoCancelamento: true,
        pagamento: true,
      },
    });
    const payment = order.pagamento!;
    const payload = this.payloadOf(payment.payload);
    const paidHere =
      payment.status === PaymentStatus.PAID &&
      payment.transactionId === notice.transactionNsu;

    const confirmed = check.success && check.paid;

    if (!confirmed) {
      // Já confirmado antes e agora a InfinitePay não confirma mais
      // (possível estorno/cancelamento): só sinaliza, uma vez
      if (paidHere) {
        await this.alertOnce(
          tx,
          order,
          payload,
          `revogado:${notice.transactionNsu}`,
          'ATENÇÃO: a InfinitePay não confirma mais o pagamento ' +
            `(transação ${notice.transactionNsu}). Possível estorno ou ` +
            'cancelamento: conferir no aplicativo/Conta Web da InfinitePay.',
        );

        return 'CONFIRMACAO_REVOGADA';
      }

      return 'NAO_CONFIRMADO';
    }

    if (check.amount !== toCents(order.total)) {
      await this.alertOnce(
        tx,
        order,
        payload,
        `valor:${notice.transactionNsu}`,
        `ATENÇÃO: pagamento ${notice.transactionNsu} confirmado pela ` +
          `InfinitePay com valor original divergente (${check.amount ?? '?'} ` +
          `centavos; pedido ${toCents(order.total)}). Não confirmado: ` +
          'tratar manualmente.',
      );

      return 'VALOR_DIVERGENTE';
    }

    if (paidHere) return 'JA_CONFIRMADO';

    if (payment.status === PaymentStatus.PAID) {
      // Outra transação paga para o mesmo pedido (link pago duas vezes)
      await this.alertOnce(
        tx,
        order,
        payload,
        `extra:${notice.transactionNsu}`,
        `ATENÇÃO: novo pagamento confirmado (transação ${notice.transactionNsu}) ` +
          'para pedido já pago. Conferir e estornar no aplicativo/Conta Web ' +
          'da InfinitePay.',
      );

      return 'PAGAMENTO_EXTRA';
    }

    const method = check.captureMethod
      ? CAPTURE_METHODS[check.captureMethod]
      : undefined;

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PAID,
        pagoEm: new Date(),
        transactionId: notice.transactionNsu,
        gatewaySlug: notice.slug,
        gateway: INFINITEPAY_GATEWAY,
        ...(method && { metodo: method }),
        ...(this.isHttpsUrl(notice.receiptUrl) && {
          comprovanteUrl: notice.receiptUrl,
        }),
        payload: {
          ...payload,
          gateway: INFINITEPAY_GATEWAY,
          origem,
          verificadoEm: new Date().toISOString(),
          captureMethod: check.captureMethod,
          installments: check.installments,
          amount: check.amount,
          paidAmount: check.paidAmount,
        } satisfies GatewayPayload,
      },
    });

    const forma = check.captureMethod
      ? (CAPTURE_LABELS[check.captureMethod] ?? check.captureMethod)
      : 'forma não informada';
    const parcelas =
      check.installments && check.installments > 1
        ? `, ${check.installments}x`
        : '';

    if (order.status === OrderStatus.CANCELED) {
      // Nunca reativa o pedido nem baixa estoque de novo (decisão comercial)
      const situacao =
        order.motivoCancelamento === CancellationReason.EXPIRACAO
          ? 'EXPIRADO (cancelado automaticamente)'
          : 'CANCELADO';

      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.CANCELED,
          descricao:
            `ATENÇÃO: pagamento confirmado pela InfinitePay (${forma}${parcelas}; ` +
            `transação ${notice.transactionNsu}) para pedido ${situacao}. ` +
            'O pedido continua cancelado e o estoque não foi baixado de novo: ' +
            'fazer o estorno manualmente no aplicativo/Conta Web da InfinitePay.',
          usuario: INFINITEPAY_ACTOR,
        },
      });

      return 'PAGO_EM_PEDIDO_CANCELADO';
    }

    if (canChangeStatus(order.status, OrderStatus.PAID)) {
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAID },
      });
      await tx.orderHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.PAID,
          descricao:
            `Pagamento confirmado pela InfinitePay (${forma}${parcelas}; ` +
            `transação ${notice.transactionNsu}).`,
          usuario: INFINITEPAY_ACTOR,
        },
      });
      // Encomenda: só registra o aviso ao ADMIN (envio fora daqui, sem
      // nunca afetar a confirmação)
      await this.notifications.orderPaid(tx, order.id);
    }

    return 'CONFIRMADO';
  }

  /**
   * Guarda os identificadores do aviso (sem duplicar, só os mais recentes)
   * com o pedido travado: quem expira ou cancela trava o mesmo pedido e
   * enxerga o aviso antes de agir.
   */
  private async recordNotice(
    orderId: number,
    paymentId: number,
    notice: PaymentNotice,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`,
      );

      const { payload } = await tx.payment.findUniqueOrThrow({
        where: { id: paymentId },
        select: { payload: true },
      });
      const atual = this.payloadOf(payload);
      const key = noticeKey(notice);

      if (atual.avisos.some((aviso) => noticeKey(aviso) === key)) return;

      const avisos = [
        ...atual.avisos,
        {
          transactionNsu: notice.transactionNsu,
          slug: notice.slug,
          recebidoEm: new Date().toISOString(),
        },
      ].slice(-MAX_AVISOS);

      await tx.payment.update({
        where: { id: paymentId },
        data: { payload: { ...atual, avisos } satisfies GatewayPayload },
      });
    });
  }

  /** Avisos de pagamento guardados no payload (para reconferir). */
  static noticesOf(value: Prisma.JsonValue | null): PaymentNoticeRecord[] {
    const data =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};

    if (!Array.isArray(data.avisos)) return [];

    return data.avisos.flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];

      const aviso = item as Record<string, unknown>;

      return ConfirmPaymentService.isIdentifier(aviso.transactionNsu) &&
        ConfirmPaymentService.isIdentifier(aviso.slug)
        ? [
            {
              transactionNsu: aviso.transactionNsu,
              slug: aviso.slug,
              recebidoEm:
                typeof aviso.recebidoEm === 'string' ? aviso.recebidoEm : '',
            },
          ]
        : [];
    });
  }

  /**
   * Alerta administrativo fora da confirmação (ex.: pedido expirado sem
   * conseguir conferir o pagamento). Chamador já travou o pedido.
   */
  async registerAlert(
    tx: Prisma.TransactionClient,
    orderId: number,
    key: string,
    descricao: string,
  ) {
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { id: true, status: true, pagamento: true },
    });

    if (!order.pagamento) return;

    await this.alertOnce(
      tx,
      order,
      this.payloadOf(order.pagamento.payload),
      key,
      descricao,
    );
  }

  /** Registra o alerta no histórico e no payload só na primeira vez. */
  private async alertOnce(
    tx: Prisma.TransactionClient,
    order: {
      id: number;
      status: OrderStatus;
      pagamento: { id: number } | null;
    },
    payload: GatewayPayload,
    key: string,
    descricao: string,
  ) {
    if (payload.alertas.includes(key)) return;

    await tx.payment.update({
      where: { id: order.pagamento!.id },
      data: {
        payload: { ...payload, alertas: [...payload.alertas, key] },
      },
    });
    await tx.orderHistory.create({
      data: {
        orderId: order.id,
        status: order.status,
        descricao,
        usuario: INFINITEPAY_ACTOR,
      },
    });
    this.logger.warn(
      `Pedido ${order.id}: alerta de pagamento (${key.split(':')[0]}).`,
    );
  }

  private payloadOf(value: Prisma.JsonValue | null): GatewayPayload {
    const data =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};

    return {
      gateway: INFINITEPAY_GATEWAY,
      origem:
        data.origem === 'retorno' || data.origem === 'reverificacao'
          ? data.origem
          : 'webhook',
      verificadoEm:
        typeof data.verificadoEm === 'string' ? data.verificadoEm : '',
      captureMethod:
        typeof data.captureMethod === 'string' ? data.captureMethod : null,
      installments:
        typeof data.installments === 'number' ? data.installments : null,
      amount: typeof data.amount === 'number' ? data.amount : null,
      paidAmount: typeof data.paidAmount === 'number' ? data.paidAmount : null,
      alertas: Array.isArray(data.alertas)
        ? data.alertas.filter(
            (item): item is string => typeof item === 'string',
          )
        : [],
      avisos: ConfirmPaymentService.noticesOf(value),
    };
  }

  private isHttpsUrl(value?: string | null): value is string {
    if (!value || value.length > 500) return false;

    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }
}
