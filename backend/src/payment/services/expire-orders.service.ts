import { HttpException, Injectable, Logger } from '@nestjs/common';
import { CancellationReason, PaymentStatus, Prisma } from '@prisma/client';

import {
  OPEN_ORDER_STATUSES,
  SISTEMA_EXPIRACAO,
  deadlineOf,
  deferralLimit,
  describeWindow,
  expirationMoment,
  formatBrasilia,
  isOpenOrder,
} from '../../order/order-payment-deadline';
import { OrderCancellationService } from '../../order/services/order-cancellation.service';
import { PrismaService } from '../../prisma/prisma.service';
import { isTransactionConflict } from '../../prisma/transaction-conflict';
import { ConfirmPaymentService, noticeKey } from './confirm-payment.service';

/** Chave do alerta: expirado sem conseguir conferir o pagamento. */
export const ALERTA_EXPIRADO_SEM_CONFIRMACAO = 'expirado-sem-confirmacao';

/** pg_try_advisory_xact_lock(classe, objeto): uma execução por vez no cluster. */
export const LOCK_EXPIRACAO = { classe: 74201, objeto: 1 } as const;

/** Pedidos processados por execução agendada (o restante fica para a próxima). */
const LOTE_MAXIMO = 50;
/** A execução agendada para de iniciar pedidos novos depois deste tempo. */
const ORCAMENTO_EXECUCAO_MS = 3 * 60 * 1000;
/** Transação que segura a trava global (maior que o orçamento). */
const TIMEOUT_TRAVA_MS = 4 * 60 * 1000;

export type ExpirationResult =
  'EXPIRADO' | 'PAGO' | 'ADIADO' | 'NO_PRAZO' | 'IGNORADO';

export interface PendingNoticeCheck {
  /** A InfinitePay confirmou um dos avisos: o pedido foi pago. */
  pago: boolean;
  /** Algum aviso não pôde ser conferido (InfinitePay fora/sem resposta). */
  indisponivel: boolean;
  /** Avisos conferidos (para detectar um aviso novo depois). */
  verificados: string[];
}

const ORDER_SELECT = {
  id: true,
  codigo: true,
  status: true,
  expiraEm: true,
  createdAt: true,
  pagamento: {
    select: {
      id: true,
      metodo: true,
      status: true,
      transactionId: true,
      gatewayOrderNsu: true,
      linkValidoAte: true,
      payload: true,
    },
  },
} satisfies Prisma.OrderSelect;

type OrderSnapshot = Prisma.OrderGetPayload<{ select: typeof ORDER_SELECT }>;

/**
 * Expiração automática dos pedidos não pagos (política em
 * order-payment-deadline.ts). Usada pelo agendador (a cada 5 minutos e na
 * inicialização), antes de criar pedido (pedidos do próprio cliente) e na
 * geração de link.
 *
 * Para cada pedido vencido:
 * 1. avisos de pagamento recebidos (webhook/retorno) são conferidos no
 *    payment_check; pago → confirma e NÃO expira;
 * 2. InfinitePay indisponível → adia, até 24 h além do vencimento; depois
 *    expira mesmo assim e gera alerta administrativo;
 * 3. com o pedido travado (o mesmo FOR UPDATE da confirmação e dos
 *    cancelamentos) confere de novo status, pagamento e avisos e cancela
 *    pelo OrderCancellationService: o estoque volta exatamente uma vez.
 *
 * Pagamento confirmado depois disso cai no alerta "pago em pedido
 * cancelado": o pedido continua cancelado e o estorno é manual.
 */
@Injectable()
export class ExpireOrdersService {
  private readonly logger = new Logger(ExpireOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly confirmPayment: ConfirmPaymentService,
    private readonly cancellation: OrderCancellationService,
  ) {}

  /**
   * Execução agendada: só uma instância por vez (trava do PostgreSQL presa
   * a uma transação; outra instância que tente ao mesmo tempo desiste).
   * null = outra execução em andamento.
   */
  async runScheduled(now: () => Date = () => new Date()) {
    try {
      return await this.prisma.$transaction(
        async (lockTx) => {
          const [trava] = await lockTx.$queryRaw<{ obtida: boolean }[]>(
            Prisma.sql`SELECT pg_try_advisory_xact_lock(${LOCK_EXPIRACAO.classe}::int, ${LOCK_EXPIRACAO.objeto}::int) AS obtida`,
          );

          if (!trava?.obtida) return null;

          return this.expireBatch(now);
        },
        { maxWait: 10000, timeout: TIMEOUT_TRAVA_MS },
      );
    } catch (error) {
      this.logger.error(
        `Expiração automática interrompida: ${(error as Error)?.message ?? error}`,
      );
      return null;
    }
  }

  /** Pedidos vencidos do próprio cliente (antes de criar um pedido novo). */
  async expireOverdueForUser(usuarioId: number, agora = new Date()) {
    const candidatos = await this.prisma.order.findMany({
      where: {
        usuarioId,
        status: { in: [...OPEN_ORDER_STATUSES] },
        OR: [{ expiraEm: null }, { expiraEm: { lte: agora } }],
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    });

    for (const { id } of candidatos) {
      await this.expireSafely(id, agora);
    }
  }

  /** Um pedido (ex.: tentativa de gerar link fora do prazo). */
  expireIfOverdue(orderId: number, agora = new Date()) {
    return this.expireSafely(orderId, agora);
  }

  /**
   * Confere no payment_check os avisos de pagamento já recebidos (exceto a
   * transação já confirmada). Usada antes de expirar e antes do cancelamento
   * pelo cliente.
   */
  async checkPendingNotices(
    pagamento: OrderSnapshot['pagamento'],
  ): Promise<PendingNoticeCheck> {
    const resultado: PendingNoticeCheck = {
      pago: false,
      indisponivel: false,
      verificados: [],
    };

    if (!pagamento?.gatewayOrderNsu) return resultado;

    const avisos = ConfirmPaymentService.noticesOf(pagamento.payload);

    for (const aviso of avisos) {
      resultado.verificados.push(noticeKey(aviso));

      if (
        pagamento.status === PaymentStatus.PAID &&
        pagamento.transactionId === aviso.transactionNsu
      ) {
        continue;
      }

      try {
        const { resultado: verificacao } = await this.confirmPayment.verify(
          {
            orderNsu: pagamento.gatewayOrderNsu,
            transactionNsu: aviso.transactionNsu,
            slug: aviso.slug,
          },
          'reverificacao',
        );

        if (verificacao === 'CONFIRMADO' || verificacao === 'JA_CONFIRMADO') {
          resultado.pago = true;
        }
      } catch (error) {
        // 4xx = resposta definitiva (dados inválidos); o resto = indisponível
        const status =
          error instanceof HttpException ? error.getStatus() : undefined;

        if (status === undefined || status >= 500) {
          resultado.indisponivel = true;
        }

        this.logger.warn(
          `Pagamento ${pagamento.id}: aviso não conferido (${status ?? 'erro'}).`,
        );
      }
    }

    return resultado;
  }

  /** Lê o pedido como a expiração precisa. */
  findSnapshot(orderId: number) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      select: ORDER_SELECT,
    });
  }

  private async expireBatch(now: () => Date) {
    const inicio = Date.now();
    const agora = now();

    // Candidatos pelo prazo; a carência é conferida pedido a pedido
    const candidatos = await this.prisma.order.findMany({
      where: {
        status: { in: [...OPEN_ORDER_STATUSES] },
        OR: [{ expiraEm: null }, { expiraEm: { lte: agora } }],
      },
      select: { id: true },
      orderBy: { expiraEm: 'asc' },
      take: LOTE_MAXIMO,
    });

    const contagem: Record<ExpirationResult, number> = {
      EXPIRADO: 0,
      PAGO: 0,
      ADIADO: 0,
      NO_PRAZO: 0,
      IGNORADO: 0,
    };

    for (const { id } of candidatos) {
      if (Date.now() - inicio > ORCAMENTO_EXECUCAO_MS) break;

      contagem[await this.expireSafely(id, now())]++;
    }

    if (contagem.EXPIRADO || contagem.PAGO || contagem.ADIADO) {
      this.logger.log(
        `Expiração automática: ${contagem.EXPIRADO} expirado(s), ` +
          `${contagem.PAGO} pago(s) na conferência, ${contagem.ADIADO} adiado(s).`,
      );
    }

    return contagem;
  }

  /** Erros de um pedido não interrompem os demais. */
  private async expireSafely(orderId: number, agora: Date) {
    try {
      return await this.expireOne(orderId, agora);
    } catch (error) {
      if (!isTransactionConflict(error)) {
        this.logger.error(
          `Pedido ${orderId}: falha na expiração (${(error as Error)?.message ?? error}).`,
        );
      }

      return 'IGNORADO' as const;
    }
  }

  private async expireOne(
    orderId: number,
    agora: Date,
  ): Promise<ExpirationResult> {
    const pedido = await this.findSnapshot(orderId);

    if (
      !pedido ||
      !isOpenOrder(pedido.status) ||
      pedido.pagamento?.status === PaymentStatus.PAID
    ) {
      return 'IGNORADO';
    }

    if (agora < expirationMoment(pedido)) return 'NO_PRAZO';

    // 1. Avisos de pagamento recebidos: confere antes de expirar
    const avisos = await this.checkPendingNotices(pedido.pagamento);

    if (avisos.pago) return 'PAGO';

    // 2. InfinitePay indisponível: adia (até 24 h além do vencimento)
    if (avisos.indisponivel && agora < deferralLimit(pedido)) return 'ADIADO';

    // 3. Pedido travado: confere tudo de novo e cancela
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.cancellation.lockOrder(tx, orderId))) return 'IGNORADO';

      const atual = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: ORDER_SELECT,
      });

      if (
        !isOpenOrder(atual.status) ||
        atual.pagamento?.status === PaymentStatus.PAID
      ) {
        return 'IGNORADO';
      }

      if (agora < expirationMoment(atual)) return 'NO_PRAZO';

      // Aviso que chegou depois da conferência: confere na próxima rodada
      const novos = ConfirmPaymentService.noticesOf(
        atual.pagamento?.payload ?? null,
      ).filter((aviso) => !avisos.verificados.includes(noticeKey(aviso)));

      if (novos.length) return 'ADIADO';

      const prazo = deadlineOf(atual);
      const metodo = atual.pagamento?.metodo;
      const forma = metodo === 'CREDIT_CARD' ? 'cartão' : 'Pix';
      const janela = metodo ? describeWindow(metodo) : '2 horas';

      await this.cancellation.cancel(tx, {
        orderId,
        codigo: atual.codigo,
        motivo: CancellationReason.EXPIRACAO,
        autor: SISTEMA_EXPIRACAO,
        em: agora,
        descricao:
          `Pedido expirado automaticamente: o prazo de pagamento por ${forma} ` +
          `(${janela}) terminou em ${formatBrasilia(prazo)} (horário de ` +
          `Brasília) sem pagamento confirmado. Estoque devolvido.`,
        observacaoEstoque: `Expiração automática — pedido ${atual.codigo}.`,
      });

      if (avisos.indisponivel) {
        await this.confirmPayment.registerAlert(
          tx,
          orderId,
          ALERTA_EXPIRADO_SEM_CONFIRMACAO,
          'ATENÇÃO: pedido expirado sem conseguir conferir na InfinitePay um ' +
            'aviso de pagamento recebido (serviço indisponível por mais de ' +
            '24 horas). Conferir no aplicativo/Conta Web da InfinitePay; se ' +
            'houve pagamento, fazer o estorno manualmente.',
        );
      }

      return 'EXPIRADO';
    });
  }
}
