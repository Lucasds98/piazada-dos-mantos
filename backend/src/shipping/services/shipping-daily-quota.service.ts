import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  ConsultaNaoRealizadaException,
  type OrigemConsulta,
} from '../route-distance.resolver';

/**
 * Consultas pagas de rota por dia, da loja inteira. Os mesmos números estão no
 * CHECK da tabela: mudar aqui exige uma migration.
 */
export const COTA_DIARIA_TOTAL = 25;
/** Cotação só com o total do dia abaixo disto: o resto fica para pedidos. */
export const COTA_DIARIA_COTACOES = 20;

/** O dia segue o do Google: vira à meia-noite do Pacífico. */
const FUSO = 'America/Los_Angeles';
/**
 * Pausa na virada: nenhuma consulta começa perto da meia-noite, para não ser
 * reservada em um dia e chegar ao Google no outro.
 */
const PAUSA_INICIO = '23:55';
const PAUSA_FIM = '00:01';

const ESPERA_CONEXAO_MS = 2000;
const ESPERA_GRAVACAO_MS = 3000;

export const COTA_ESGOTADA: Readonly<Record<OrigemConsulta, string>> =
  Object.freeze({
    cotacao:
      'O cálculo de frete atingiu o limite de hoje. Fale com a loja pelo WhatsApp ou tente novamente após as 5h da manhã.',
    pedido:
      'Não conseguimos calcular o frete para finalizar agora, e nenhum pedido foi criado. Fale com a loja pelo WhatsApp ou tente novamente após as 5h da manhã.',
  });
export const COTA_EM_PAUSA =
  'O cálculo de frete está em uma pausa diária de poucos minutos. Tente novamente em instantes.';
export const COTA_INDISPONIVEL =
  'O cálculo da rota de entrega está indisponível no momento. Tente novamente em instantes.';

const HORA_PACIFICO = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Mesma pausa do SQL, pelo relógio da aplicação (conferência final). */
export function emPausaDaVirada(agora: number) {
  const hora = HORA_PACIFICO.format(agora);

  return hora >= PAUSA_INICIO || hora < PAUSA_FIM;
}

/**
 * Um único comando decide e soma, pelo relógio do banco (igual para todas as
 * instâncias). Em disputa, o PostgreSQL trava a linha do dia e reavalia o
 * limite com o valor já gravado pela outra requisição.
 */
function sqlReserva(origem: OrigemConsulta, agora?: Date) {
  const cotacao = origem === 'cotacao' ? 1 : 0;
  const teto = origem === 'cotacao' ? COTA_DIARIA_COTACOES : COTA_DIARIA_TOTAL;

  return Prisma.sql`
    WITH relogio AS (
      SELECT COALESCE(
        CAST(${agora?.toISOString() ?? null}::text AS timestamptz),
        clock_timestamp()
      ) AS agora
    ), dia_local AS (
      SELECT agora, agora AT TIME ZONE ${FUSO}::text AS pacifico FROM relogio
    ), situacao AS (
      SELECT agora, pacifico::date AS dia,
        (pacifico::time >= CAST(${PAUSA_INICIO}::text AS time)
          OR pacifico::time < CAST(${PAUSA_FIM}::text AS time)) AS pausa
      FROM dia_local
    ), reserva AS (
      INSERT INTO "shipping_route_usage" AS u
        ("dia", "cotacoes", "pedidos", "updatedAt")
      SELECT dia, ${cotacao}::int, ${1 - cotacao}::int, agora AT TIME ZONE 'UTC'
      FROM situacao
      WHERE NOT pausa
      ON CONFLICT ("dia") DO UPDATE
      SET "cotacoes" = u."cotacoes" + EXCLUDED."cotacoes",
          "pedidos" = u."pedidos" + EXCLUDED."pedidos",
          "updatedAt" = EXCLUDED."updatedAt"
      WHERE u."cotacoes" + u."pedidos" < ${teto}::int
      RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM reserva) AS reservado, pausa FROM situacao
  `;
}

/**
 * Limite diário GLOBAL das consultas pagas de rota, gravado no banco: vale
 * para todas as instâncias e sobrevive a reinícios.
 *
 * Só `reservar()` concluída sem erro autoriza UMA consulta. A reserva não é
 * devolvida: timeout, erro ou falta de rota também podem ter sido cobrados.
 */
@Injectable()
export class ShippingDailyQuota {
  private readonly logger = new Logger(ShippingDailyQuota.name);

  constructor(private readonly prisma: PrismaService) {}

  /** `agora` existe só para os testes; a API nunca o informa. */
  async reservar(origem: OrigemConsulta, agora?: Date): Promise<void> {
    let linhas: { reservado: unknown; pausa: unknown }[];

    try {
      // Transação própria (nunca a do pedido): só termina depois do COMMIT, e
      // um pedido desfeito não devolve a consulta. Sem nova tentativa: uma
      // resposta perdida pode ter sido gravada.
      linhas = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL statement_timeout = 2500`;

          return tx.$queryRaw<{ reservado: unknown; pausa: unknown }[]>(
            sqlReserva(origem, agora),
          );
        },
        {
          maxWait: ESPERA_CONEXAO_MS,
          timeout: ESPERA_GRAVACAO_MS,
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        },
      );
    } catch (error) {
      const { name, code } = (error ?? {}) as { name?: string; code?: string };

      return this.indisponivel(code ?? name ?? 'erro');
    }

    const linha = linhas?.[0];

    if (linha?.reservado === true) return;

    if (linha?.reservado !== false) {
      return this.indisponivel('resposta inesperada');
    }

    if (linha.pausa === true) {
      throw this.recusa('PAUSA_COTA_FRETE', COTA_EM_PAUSA);
    }

    this.logger.warn(`Cota diária de rotas esgotada (${origem}).`);

    throw this.recusa('COTA_DIARIA_FRETE', COTA_ESGOTADA[origem]);
  }

  // 429: o site já mostra ao cliente o texto deste status
  private recusa(code: string, message: string) {
    return new ConsultaNaoRealizadaException(
      { statusCode: HttpStatus.TOO_MANY_REQUESTS, code, message },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private indisponivel(motivo: string): never {
    this.logger.error(`Contador diário de rotas falhou: ${motivo}.`);

    throw new ConsultaNaoRealizadaException(
      COTA_INDISPONIVEL,
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}
