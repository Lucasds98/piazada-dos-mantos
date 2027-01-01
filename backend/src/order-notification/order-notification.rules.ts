import { OrderNotificationStatus as Status } from '@prisma/client';

const MINUTO = 60 * 1000;

/** Esperas depois de cada falha temporária: 1 envio + até 5 repetições. */
export const ESPERAS_MS = [1, 5, 15, 60, 360].map(
  (minutos) => minutos * MINUTO,
);

/**
 * Envio reservado há mais que isso: o processo caiu no meio. Não se sabe se
 * o e-mail saiu, então vira "incerto" (nunca é repetido sozinho).
 */
export const RESERVA_EXPIRA_MS = 15 * MINUTO;

/**
 * Estados que aceitam reenvio manual. Inclui ENVIADO: o servidor aceitou,
 * mas o e-mail ainda pode ter se perdido ou caído no spam.
 */
export const REENVIAVEIS: Status[] = [
  Status.ENVIADO,
  Status.FALHA,
  Status.INCERTO,
];
