import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  Usuario,
} from '@prisma/client';

import {
  MINIMO_PARA_LINK_MS,
  deadlineOf,
  formatBrasilia,
} from '../../order/order-payment-deadline';
import { PrismaService } from '../../prisma/prisma.service';
import { buildChargeItems } from '../infinitepay/infinitepay.amount';
import {
  InfinitePayClient,
  LinkPaymentMethod,
} from '../infinitepay/infinitepay.client';
import { INFINITEPAY_GATEWAY } from '../infinitepay/infinitepay.config';
import { ExpireOrdersService } from './expire-orders.service';

export { INFINITEPAY_GATEWAY };

/** Formas de pagamento do Checkout Integrado (documentação: Pix e cartão). */
export const ONLINE_PAYMENT_METHODS: readonly PaymentMethod[] = [
  PaymentMethod.PIX,
  PaymentMethod.CREDIT_CARD,
];

export const PEDIDO_SEM_PAGAMENTO = 'Este pedido não aceita mais pagamento.';

const prazoEncerrado = (prazo: Date, agora: Date) =>
  new ConflictException({
    statusCode: 409,
    code: 'PRAZO_PAGAMENTO_ENCERRADO',
    message:
      prazo <= agora
        ? `O prazo de pagamento deste pedido terminou em ${formatBrasilia(prazo)} (horário de Brasília). Faça um novo pedido.`
        : `O prazo de pagamento deste pedido termina em ${formatBrasilia(prazo)} (horário de Brasília) e não há tempo para iniciar um novo pagamento. Se você já pagou, aguarde a confirmação.`,
    expiraEm: prazo,
  });

const PAYABLE_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.WAITING_PAYMENT,
];

/**
 * Gera (ou reaproveita) o checkout hospedado da InfinitePay para um pedido
 * do próprio cliente. Valores e itens vêm só do snapshot do pedido.
 *
 * Um checkout por pedido: o order_nsu (UUID aleatório) é reservado antes da
 * chamada e a URL só é gravada uma vez. Chamadas repetidas devolvem a URL já
 * gravada; chamadas simultâneas usam o mesmo order_nsu e o mesmo conteúdo
 * (a documentação informa que a requisição idêntica devolve o mesmo link).
 *
 * Pedido cancelado (ou que deixou de aceitar pagamento) nunca recebe link,
 * nem novo nem reaproveitado. A InfinitePay não permite cancelar um link já
 * emitido: se o pedido for cancelado DURANTE a chamada à API, o link criado
 * não é gravado nem devolvido ao cliente (status conferido de novo com o
 * pedido travado, o mesmo lock do cancelamento).
 *
 * Prazo: o link sai com valid_until = expiraEm do pedido (Pix 2 h, cartão
 * 24 h; link de cartão aceita só cartão). Link novo ou reaproveitado só com
 * pelo menos 5 minutos de prazo; pedido vencido é expirado na hora (estoque
 * devolvido) e nunca recebe link.
 */
@Injectable()
export class CreateCheckoutService {
  private readonly logger = new Logger(CreateCheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly infinitePay: InfinitePayClient,
    private readonly expireOrders: ExpireOrdersService,
  ) {}

  async execute(usuario: Pick<Usuario, 'id' | 'email'>, orderId: number) {
    // Configuração ausente → 503 antes de qualquer gravação
    const config = this.infinitePay.settings;

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, usuarioId: usuario.id },
      include: { itens: { orderBy: { id: 'asc' } }, pagamento: true },
    });

    if (!order || !order.pagamento) {
      throw new NotFoundException('Pedido não encontrado.');
    }

    const payment = order.pagamento;

    if (payment.status === PaymentStatus.PAID) {
      throw new ConflictException(
        'O pagamento deste pedido já foi confirmado.',
      );
    }

    if (!PAYABLE_STATUSES.includes(order.status)) {
      throw new ConflictException(PEDIDO_SEM_PAGAMENTO);
    }

    if (!ONLINE_PAYMENT_METHODS.includes(payment.metodo)) {
      throw new ConflictException(
        'A forma de pagamento deste pedido não está disponível online.',
      );
    }

    const prazo = deadlineOf(order);
    const agora = new Date();

    if (prazo <= agora) {
      // Pedido vencido: expira agora (se já passou a carência) e recusa
      await this.expireOrders.expireIfOverdue(order.id, agora);
      throw prazoEncerrado(prazo, agora);
    }

    // Link vencido ou quase vencido nunca é gerado nem reaproveitado
    const validoAte = payment.linkValidoAte ?? prazo;

    if (validoAte.getTime() - agora.getTime() < MINIMO_PARA_LINK_MS) {
      throw prazoEncerrado(validoAte, agora);
    }

    if (payment.checkoutUrl) {
      return { checkoutUrl: payment.checkoutUrl, reaproveitado: true };
    }

    // Sem API Key não há valid_until: nenhum link é emitido (nada reservado)
    if (!this.infinitePay.canCreateLinks) {
      this.logger.warn(
        'Link de pagamento não gerado: configure INFINITEPAY_API_KEY.',
      );
      throw new ServiceUnavailableException(
        'O pagamento online está indisponível no momento. Tente novamente em instantes.',
      );
    }

    // Itens validados antes de reservar o order_nsu
    const items = buildChargeItems(order);

    // valid_until = prazo do pedido (o mesmo em chamadas simultâneas)
    await this.prisma.payment.updateMany({
      where: { id: payment.id, gatewayOrderNsu: null },
      data: {
        gatewayOrderNsu: randomUUID(),
        gateway: INFINITEPAY_GATEWAY,
        linkValidoAte: prazo,
      },
    });

    const reserved = await this.prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      select: { gatewayOrderNsu: true, checkoutUrl: true, linkValidoAte: true },
    });

    if (reserved.checkoutUrl) {
      return { checkoutUrl: reserved.checkoutUrl, reaproveitado: true };
    }

    const { url } = await this.infinitePay.createLink({
      items,
      orderNsu: reserved.gatewayOrderNsu!,
      redirectUrl: `${config.frontendUrl}/pedido-confirmado/${order.id}`,
      validUntil: reserved.linkValidoAte ?? prazo,
      metodo: payment.metodo as LinkPaymentMethod,
    });

    await this.prisma.$transaction(async (tx) => {
      // Mesmo lock do cancelamento: depois dele o status não muda mais aqui
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM "orders" WHERE id = ${order.id} FOR UPDATE`,
      );

      const atual = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        select: { status: true },
      });

      if (!PAYABLE_STATUSES.includes(atual.status)) {
        throw new ConflictException(PEDIDO_SEM_PAGAMENTO);
      }

      // Prazo acabou durante a chamada: o link (já vencido) não é gravado
      if (prazo <= new Date()) {
        throw prazoEncerrado(prazo, new Date());
      }

      await tx.payment.updateMany({
        where: { id: payment.id, checkoutUrl: null },
        data: { checkoutUrl: url },
      });

      // Pendente → Aguardando pagamento (uma única vez)
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING },
        data: { status: OrderStatus.WAITING_PAYMENT },
      });

      if (moved.count === 1) {
        await tx.orderHistory.create({
          data: {
            orderId: order.id,
            status: OrderStatus.WAITING_PAYMENT,
            descricao: 'Checkout de pagamento InfinitePay gerado.',
            usuario: usuario.email,
          },
        });
      }
    });

    const saved = await this.prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      select: { checkoutUrl: true },
    });

    return { checkoutUrl: saved.checkoutUrl!, reaproveitado: false };
  }
}
