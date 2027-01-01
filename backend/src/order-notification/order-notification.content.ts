import { Prisma } from '@prisma/client';

/** Item sob encomenda copiado na confirmação do pagamento. */
export type NotificationItem = {
  produto: string;
  time: string | null;
  modelo: string;
  tamanho: string;
  quantidade: number;
};

/** Lê o conteúdo gravado, ignorando o que não tiver o formato esperado. */
export function itemsOf(conteudo: Prisma.JsonValue): NotificationItem[] {
  const itens =
    conteudo && typeof conteudo === 'object' && !Array.isArray(conteudo)
      ? conteudo.itens
      : null;

  if (!Array.isArray(itens)) return [];

  return itens.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];

    const { produto, time, modelo, tamanho, quantidade } = item;

    return typeof produto === 'string' &&
      typeof modelo === 'string' &&
      typeof tamanho === 'string' &&
      typeof quantidade === 'number'
      ? [
          {
            produto,
            time: typeof time === 'string' ? time : null,
            modelo,
            tamanho,
            quantidade,
          },
        ]
      : [];
  });
}

const escape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** O servidor pode estar em outro fuso: sempre o horário da loja. */
const dataHora = (value: Date) =>
  value.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const COLUNAS: readonly (readonly [
  string,
  (item: NotificationItem) => string,
])[] = [
  ['Produto', (item) => item.produto],
  ['Time', (item) => item.time ?? '—'],
  ['Versão', (item) => item.modelo],
  ['Tamanho', (item) => item.tamanho],
  ['Quantidade', (item) => String(item.quantidade)],
];

/** E-mail ao administrador: só pedido, pagamento e itens (nada do cliente). */
export function preorderEmail(params: {
  orderId: number;
  codigo: string;
  pagoEm: Date | null;
  itens: NotificationItem[];
  frontendUrl?: string;
}) {
  const pago = params.pagoEm ? dataHora(params.pagoEm) : 'não informada';
  const url = params.frontendUrl
    ? `${params.frontendUrl.replace(/\/$/, '')}/admin/orders/${params.orderId}`
    : null;
  const celula = 'border:1px solid #ddd;padding:8px;text-align:left';

  return {
    subject: `Nova encomenda paga — pedido ${params.codigo}`,
    text: [
      'Nova encomenda paga',
      '',
      `Pedido: ${params.codigo}`,
      `Pagamento confirmado em: ${pago}`,
      '',
      'Itens sob encomenda:',
      ...params.itens.map(
        (item) =>
          `- ${COLUNAS.map(([nome, valor]) => `${nome}: ${valor(item)}`).join(' | ')}`,
      ),
      ...(url ? ['', `Abrir no painel: ${url}`] : []),
    ].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:auto">
        <h2>Nova encomenda paga</h2>
        <p>
          Pedido: <strong>${escape(params.codigo)}</strong><br>
          Pagamento confirmado em: <strong>${escape(pago)}</strong>
        </p>
        <p>Itens sob encomenda:</p>
        <table style="border-collapse:collapse;width:100%">
          <tr>${COLUNAS.map(([nome]) => `<th style="${celula}">${nome}</th>`).join('')}</tr>
          ${params.itens
            .map(
              (item) =>
                `<tr>${COLUNAS.map(([, valor]) => `<td style="${celula}">${escape(valor(item))}</td>`).join('')}</tr>`,
            )
            .join('')}
        </table>
        ${url ? `<p><a href="${escape(url)}">Abrir o pedido no painel</a></p>` : ''}
      </div>
    `,
  };
}
