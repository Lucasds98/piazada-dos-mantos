import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma, ProductAvailability } from '@prisma/client';

import {
  ORDER_NOTIFICATION_CONFIG,
  type OrderNotificationConfig,
} from '../order-notification.config';
import { NotificationItem } from '../order-notification.content';

/**
 * Registra o aviso "encomenda paga" na MESMA transação que muda o pedido para
 * Pago. Só grava uma linha: o envio é feito depois, pelo agendador.
 *
 * Nunca atrapalha o pagamento: tudo roda dentro de um SAVEPOINT; em caso de
 * erro só esta parte é desfeita e a confirmação segue normalmente. O tempo
 * de cada comando é limitado: sem isso, uma tabela de avisos travada (ex.:
 * manutenção) prenderia a transação do pagamento até ela ser desfeita.
 */
@Injectable()
export class RegisterOrderNotificationService {
  private readonly logger = new Logger(RegisterOrderNotificationService.name);

  constructor(
    @Inject(ORDER_NOTIFICATION_CONFIG)
    private readonly config: OrderNotificationConfig,
  ) {}

  async orderPaid(tx: Prisma.TransactionClient, orderId: number) {
    // Desligado: nenhuma consulta (nem depende das tabelas novas)
    if (!this.config.ativo) return;

    await tx.$executeRaw`SAVEPOINT aviso_encomenda`;

    try {
      // LOCAL: vale só nesta transação; o ROLLBACK TO também o desfaz
      await tx.$executeRaw`SET LOCAL statement_timeout = '2s'`;
      await this.register(tx, orderId);
      await tx.$executeRaw`SET LOCAL statement_timeout TO DEFAULT`;
    } catch (error) {
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT aviso_encomenda`;

      this.logger.error(
        `Pedido ${orderId}: aviso de encomenda não registrado (${
          (error as { code?: string } | null)?.code ?? 'erro inesperado'
        }). O pagamento não foi afetado.`,
      );
    }
  }

  private async register(tx: Prisma.TransactionClient, orderId: number) {
    const itens = await tx.orderItem.findMany({
      where: { orderId, modoVenda: ProductAvailability.SOB_ENCOMENDA },
      orderBy: { id: 'asc' },
      select: {
        nomeProduto: true,
        variante: true,
        tamanho: true,
        quantidade: true,
        // O time não faz parte do snapshot do pedido
        Product: { select: { team: { select: { nome: true } } } },
        variant: {
          select: { product: { select: { team: { select: { nome: true } } } } },
        },
      },
    });

    if (itens.length === 0) return;

    // Um por pedido (índice único): repetição é ignorada sem erro
    await tx.orderNotification.createMany({
      data: [
        {
          orderId,
          proximaTentativaEm: new Date(),
          conteudo: {
            itens: itens.map((item): NotificationItem => ({
              produto: item.nomeProduto,
              time: item.Product?.team.nome ?? item.variant.product.team.nome,
              modelo: item.variante,
              tamanho: item.tamanho,
              quantidade: item.quantidade,
            })),
          },
        },
      ],
      skipDuplicates: true,
    });
  }
}
