import { OrderStatus, TrackingEvent } from '@prisma/client';

/**
 * Catálogo FIXO do acompanhamento Piazada, na ordem da timeline. Rótulo e
 * frase ficam aqui para o frontend não duplicar textos nem a sequência.
 */
export const TRACKING_CATALOG: readonly {
  evento: TrackingEvent;
  rotulo: string;
  frase: string;
}[] = [
  {
    evento: TrackingEvent.COMPRA_CONFIRMADA,
    rotulo: 'Compra confirmada',
    frase: 'Recebemos o seu pedido',
  },
  {
    evento: TrackingEvent.VALIDACAO_FORNECEDOR,
    rotulo: 'Validação com o fornecedor',
    frase: 'Estamos validando seu pedido com o fornecedor',
  },
  {
    evento: TrackingEvent.VALIDACAO_FORNECEDOR_CONFIRMADA,
    rotulo: 'Validação com o fornecedor confirmada',
    frase: 'O fornecedor confirmou o seu pedido',
  },
  {
    evento: TrackingEvent.EM_PRODUCAO,
    rotulo: 'Em produção',
    frase: 'Seu pedido está em produção',
  },
  {
    evento: TrackingEvent.DESPACHADO,
    rotulo: 'Pedido despachado',
    frase: 'Seu pedido foi despachado',
  },
  {
    evento: TrackingEvent.CHEGOU_BRASIL,
    rotulo: 'Chegou ao Brasil',
    frase: 'Seu pedido chegou ao Brasil',
  },
  {
    evento: TrackingEvent.EM_CURITIBA,
    rotulo: 'Em Curitiba',
    frase: 'Seu pedido está em Curitiba',
  },
  {
    evento: TrackingEvent.SAIU_PARA_ENTREGA,
    rotulo: 'Saiu para entrega',
    frase: 'Seu pedido saiu para entrega',
  },
  {
    evento: TrackingEvent.ENTREGUE,
    rotulo: 'Pedido entregue',
    frase: 'Seu pedido foi entregue',
  },
];

export const trackingIndex = (evento: TrackingEvent) =>
  TRACKING_CATALOG.findIndex((item) => item.evento === evento);

export const trackingInfo = (evento: TrackingEvent) =>
  TRACKING_CATALOG[trackingIndex(evento)];

type StoredEvent = {
  evento: TrackingEvent;
  observacao: string | null;
  createdAt: Date;
  registradoPor?: string | null;
};

/**
 * Motivo pelo qual o pedido não recebe novas etapas (null = pode avançar).
 * Usado pelo registro de etapas e pelas ações expostas ao ADMIN.
 */
export function trackingClosedReason(
  status: OrderStatus,
  events: readonly StoredEvent[],
): string | null {
  if (status === OrderStatus.CANCELED || status === OrderStatus.REFUNDED) {
    return 'Pedido cancelado ou reembolsado não recebe novas etapas de acompanhamento.';
  }

  if (currentTrackingEvent(events)?.evento === TrackingEvent.ENTREGUE) {
    return 'Pedido já entregue: o acompanhamento está concluído.';
  }

  return null;
}

/** Evento mais avançado registrado (a timeline só avança). */
export function currentTrackingEvent<T extends StoredEvent>(
  events: readonly T[],
): T | null {
  return events.reduce<T | null>(
    (current, event) =>
      !current || trackingIndex(event.evento) > trackingIndex(current.evento)
        ? event
        : current,
    null,
  );
}

/**
 * Timeline já resolvida para o cliente: eventos registrados (o último é o
 * atual) + etapas posteriores ainda possíveis. Etapas puladas (anteriores
 * ao atual e não registradas) ficam de fora. `registradoPor` (e-mail de
 * quem registrou) só entra na visão do ADMIN.
 */
export function resolveTracking(
  codigo: string | null,
  events: readonly StoredEvent[],
  { comResponsavel = false }: { comResponsavel?: boolean } = {},
) {
  const atual = currentTrackingEvent(events);
  const atualIndex = atual ? trackingIndex(atual.evento) : -1;
  const responsavel = (event: StoredEvent) =>
    comResponsavel ? { registradoPor: event.registradoPor ?? null } : {};

  const registrados = [...events]
    .sort((a, b) => trackingIndex(a.evento) - trackingIndex(b.evento))
    .map((event) => ({
      ...trackingInfo(event.evento),
      estado: event === atual ? ('atual' as const) : ('concluida' as const),
      observacao: event.observacao,
      createdAt: event.createdAt,
      ...responsavel(event),
    }));

  const futuras = TRACKING_CATALOG.slice(atualIndex + 1).map((item) => ({
    ...item,
    estado: 'futura' as const,
    observacao: null,
    createdAt: null,
  }));

  return {
    codigo,
    atual: atual
      ? {
          ...trackingInfo(atual.evento),
          observacao: atual.observacao,
          createdAt: atual.createdAt,
          ...responsavel(atual),
        }
      : null,
    etapas: [...registrados, ...futuras],
  };
}
