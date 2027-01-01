import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  OrderNotificationAttemptResult as Result,
  OrderNotificationOrigin as Origin,
  OrderNotificationStatus as Status,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  PreorderMailClient,
  PreorderMailResult,
} from '../email/preorder-mail.client';
import {
  ORDER_NOTIFICATION_CONFIG,
  type OrderNotificationConfig,
} from '../order-notification.config';
import { itemsOf, preorderEmail } from '../order-notification.content';
import { ESPERAS_MS, RESERVA_EXPIRA_MS } from '../order-notification.rules';

const LOTE = 10;

const PROCESSO_INTERROMPIDO = {
  erroCodigo: 'PROCESSO_INTERROMPIDO',
  erro: 'O sistema foi reiniciado durante o envio; não há como saber se saiu.',
};

const ATTEMPT_RESULT: Record<PreorderMailResult['resultado'], Result> = {
  ENVIADO: Result.ENVIADO,
  TEMPORARIA: Result.FALHA_TEMPORARIA,
  DEFINITIVA: Result.FALHA_DEFINITIVA,
  INCERTO: Result.INCERTO,
};

/**
 * Envio dos avisos pendentes, fora da transação do pagamento. Cada envio é
 * RESERVADO por uma atualização condicional (PENDENTE → ENVIANDO) antes de
 * sair: com várias instâncias ou execuções, só uma consegue.
 */
@Injectable()
export class SendOrderNotificationsService {
  private readonly logger = new Logger(SendOrderNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: PreorderMailClient,
    @Inject(ORDER_NOTIFICATION_CONFIG)
    private readonly config: OrderNotificationConfig,
  ) {}

  async run(agora: Date = new Date()) {
    if (!this.config.ativo) return;

    await this.expireReservations(agora);

    if (!this.config.email) return;

    const pendentes = await this.prisma.orderNotification.findMany({
      where: { status: Status.PENDENTE, proximaTentativaEm: { lte: agora } },
      orderBy: { id: 'asc' },
      take: LOTE,
      select: { id: true },
    });

    for (const { id } of pendentes) {
      try {
        await this.sendOne(id, agora);
      } catch (error) {
        // Não impede os demais (a reserva vencida resolve este)
        this.logger.error(
          `Aviso ${id}: erro no processamento (${
            (error as { code?: string } | null)?.code ?? 'inesperado'
          }).`,
        );
      }
    }
  }

  private async sendOne(id: number, agora: Date) {
    const claimed = await this.claim(id, agora);

    if (!claimed) return;

    const { codigo, pagamento } = claimed.order;
    const result = await this.mail.send(
      preorderEmail({
        orderId: claimed.orderId,
        codigo,
        pagoEm: pagamento?.pagoEm ?? null,
        itens: itemsOf(claimed.conteudo),
        frontendUrl: process.env.FRONTEND_URL,
      }),
    );

    await this.finish(id, claimed, result);

    this.logger.log(
      `Aviso ${id} (envio ${claimed.tentativas}): ${result.resultado}${
        'erroCodigo' in result ? ` (${result.erroCodigo})` : ''
      }.`,
    );
  }

  private claim(id: number, agora: Date) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.orderNotification.updateMany({
        where: {
          id,
          status: Status.PENDENTE,
          proximaTentativaEm: { lte: agora },
        },
        data: {
          status: Status.ENVIANDO,
          // Hora relida: os envios anteriores da rodada levam tempo
          reservadoEm: new Date(Math.max(agora.getTime(), Date.now())),
          tentativas: { increment: 1 },
        },
      });

      if (!count) return null;

      // Reenvio pedido pelo ADMIN já tem o registro; senão é automático
      const pedido = await tx.orderNotificationAttempt.findFirst({
        where: { notificationId: id, resultado: Result.AGUARDANDO },
        select: { id: true },
      });
      const attempt = pedido
        ? await tx.orderNotificationAttempt.update({
            where: { id: pedido.id },
            data: { resultado: Result.EM_ANDAMENTO },
            select: { id: true },
          })
        : await tx.orderNotificationAttempt.create({
            data: {
              notificationId: id,
              origem: Origin.AUTOMATICA,
              resultado: Result.EM_ANDAMENTO,
            },
            select: { id: true },
          });
      const notification = await tx.orderNotification.findUniqueOrThrow({
        where: { id },
        select: {
          orderId: true,
          tentativas: true,
          conteudo: true,
          order: {
            select: { codigo: true, pagamento: { select: { pagoEm: true } } },
          },
        },
      });

      return { ...notification, attemptId: attempt.id };
    });
  }

  private async finish(
    id: number,
    { attemptId, tentativas }: { attemptId: number; tentativas: number },
    result: PreorderMailResult,
  ) {
    const agora = new Date();
    const erro =
      result.resultado === 'ENVIADO'
        ? { erroCodigo: null, erro: null }
        : { erroCodigo: result.erroCodigo, erro: result.erro };
    const espera =
      result.resultado === 'TEMPORARIA'
        ? ESPERAS_MS[tentativas - 1]
        : undefined;
    // Repetições esgotadas também encerram em falha
    const status =
      result.resultado === 'ENVIADO'
        ? Status.ENVIADO
        : result.resultado === 'INCERTO'
          ? Status.INCERTO
          : espera === undefined
            ? Status.FALHA
            : Status.PENDENTE;

    await this.prisma.$transaction([
      this.prisma.orderNotificationAttempt.updateMany({
        where: { id: attemptId, resultado: Result.EM_ANDAMENTO },
        data: {
          resultado: ATTEMPT_RESULT[result.resultado],
          finalizadaEm: agora,
          ...erro,
        },
      }),
      this.prisma.orderNotification.updateMany({
        where: { id, status: Status.ENVIANDO },
        data: {
          status,
          reservadoEm: null,
          proximaTentativaEm:
            espera === undefined ? null : new Date(agora.getTime() + espera),
          ...(status === Status.ENVIADO && { enviadoEm: agora }),
          ...erro,
        },
      }),
    ]);
  }

  /** Envios reservados e nunca concluídos (reinício no meio): incertos. */
  private async expireReservations(agora: Date) {
    const presa = {
      status: Status.ENVIANDO,
      reservadoEm: { lt: new Date(agora.getTime() - RESERVA_EXPIRA_MS) },
    };
    const presos = await this.prisma.orderNotification.findMany({
      where: presa,
      select: { id: true },
      take: LOTE,
    });

    for (const { id } of presos) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.orderNotification.updateMany({
          where: { id, ...presa },
          data: {
            status: Status.INCERTO,
            reservadoEm: null,
            proximaTentativaEm: null,
            ...PROCESSO_INTERROMPIDO,
          },
        });

        if (!count) return;

        await tx.orderNotificationAttempt.updateMany({
          where: { notificationId: id, resultado: Result.EM_ANDAMENTO },
          data: {
            resultado: Result.INCERTO,
            finalizadaEm: agora,
            ...PROCESSO_INTERROMPIDO,
          },
        });
      });
      this.logger.warn(`Aviso ${id}: envio interrompido marcado como incerto.`);
    }
  }
}
