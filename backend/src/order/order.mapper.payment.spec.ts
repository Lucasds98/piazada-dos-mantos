import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { OrderMapper, OrderWithRelations } from './order.mapper';

function order(
  status: OrderStatus,
  pagamento: Partial<NonNullable<OrderWithRelations['pagamento']>> = {},
): OrderWithRelations {
  return {
    id: 5,
    codigo: 'PZM-20261219-AAAA',
    status,
    usuarioId: 10,
    subtotal: new Prisma.Decimal('169.99'),
    desconto: new Prisma.Decimal(0),
    frete: new Prisma.Decimal('25.90'),
    total: new Prisma.Decimal('195.89'),
    itens: [],
    historico: [],
    acompanhamento: [],
    usuario: { id: 10, nome: 'Cliente', email: 'c@teste.local' },
    pagamento: {
      id: 7,
      orderId: 5,
      metodo: PaymentMethod.CREDIT_CARD,
      status: PaymentStatus.PAID,
      valor: new Prisma.Decimal('195.89'),
      transactionId: 'tx-1',
      gateway: 'INFINITEPAY',
      gatewayOrderNsu: '7d1c4a3e-1111-4c8a-9a39-000000000001',
      checkoutUrl: 'https://checkout.infinitepay.io/x',
      gatewaySlug: 'abc123',
      comprovanteUrl: 'https://comprovante.example/1',
      pixCode: null,
      qrCode: null,
      pagoEm: new Date('2026-12-19T10:00:00Z'),
      payload: {
        amount: 19589,
        paidAmount: 21000,
        installments: 6,
        alertas: [],
      },
      createdAt: new Date(),
      updatedAt: new Date(),
      ...pagamento,
    },
  } as unknown as OrderWithRelations;
}

describe('OrderMapper — pagamento InfinitePay', () => {
  it('cliente: só forma, status, valor, data e se é online', () => {
    const response = OrderMapper.toResponse(order(OrderStatus.PAID));

    expect(response.pagamento).toEqual({
      id: 7,
      metodo: PaymentMethod.CREDIT_CARD,
      status: PaymentStatus.PAID,
      valor: 195.89,
      pagoEm: new Date('2026-12-19T10:00:00Z'),
      online: true,
    });
    const text = JSON.stringify(response);
    expect(text).not.toContain('7d1c4a3e');
    expect(text).not.toContain('tx-1');
    expect(text).not.toContain('checkout.infinitepay.io');
    expect(response).not.toHaveProperty('atencaoPagamento');
    expect(response).not.toHaveProperty('motivosAtencaoPagamento');
  });

  it('ADMIN: dados confirmados, valores em reais e juros visíveis', () => {
    const response = OrderMapper.toResponse(order(OrderStatus.PAID), {
      withCliente: true,
    });

    expect(response.pagamento).toMatchObject({
      gateway: 'INFINITEPAY',
      transacao: 'tx-1',
      slug: 'abc123',
      parcelas: 6,
      valorCobrado: 195.89,
      valorPago: 210,
      alertas: 0,
    });
    // order_nsu nunca é exposto, nem ao ADMIN
    expect(JSON.stringify(response)).not.toContain('7d1c4a3e');
    expect(response.atencaoPagamento).toBe(false);
  });

  it('ADMIN: pago em pedido cancelado exige atenção (detalhe e lista)', () => {
    const canceled = order(OrderStatus.CANCELED);

    expect(
      OrderMapper.toResponse(canceled, { withCliente: true }).atencaoPagamento,
    ).toBe(true);
    expect(
      OrderMapper.toSummary(canceled, { withCliente: true }).atencaoPagamento,
    ).toBe(true);
    expect(OrderMapper.toSummary(canceled)).not.toHaveProperty(
      'atencaoPagamento',
    );
  });

  it('ADMIN: alerta registrado na confirmação exige atenção', () => {
    const flagged = order(OrderStatus.WAITING_PAYMENT, {
      status: PaymentStatus.PENDING,
      payload: { alertas: ['valor:tx-9'] },
    });

    expect(
      OrderMapper.toResponse(flagged, { withCliente: true }).atencaoPagamento,
    ).toBe(true);
  });

  it('pedido sem gateway (anterior à E7.7): online false, sem atenção', () => {
    const legacy = order(OrderStatus.PENDING, {
      status: PaymentStatus.PENDING,
      gatewayOrderNsu: null,
      gateway: null,
      payload: null,
    });

    expect(OrderMapper.toResponse(legacy).pagamento?.online).toBe(false);
    expect(
      OrderMapper.toResponse(legacy, { withCliente: true }).atencaoPagamento,
    ).toBe(false);
  });

  it('ADMIN: motivo "pago em pedido cancelado" no detalhe e na lista; cliente não vê', () => {
    const canceled = order(OrderStatus.CANCELED);
    const motivo = {
      codigo: 'PAGO_EM_PEDIDO_CANCELADO',
      descricao:
        'Pagamento confirmado pela InfinitePay em pedido cancelado: estorno manual.',
    };

    expect(
      OrderMapper.toResponse(canceled, { withCliente: true })
        .motivosAtencaoPagamento,
    ).toEqual([motivo]);
    expect(
      OrderMapper.toSummary(canceled, { withCliente: true })
        .motivosAtencaoPagamento,
    ).toEqual([motivo]);
    expect(OrderMapper.toResponse(canceled)).not.toHaveProperty(
      'motivosAtencaoPagamento',
    );
  });

  it('ADMIN: cada tipo de alerta vira um motivo, sem repetir por transação', () => {
    const flagged = order(OrderStatus.PAID, {
      payload: {
        alertas: ['valor:tx-9', 'extra:tx-10', 'extra:tx-11', 'revogado:tx-1'],
      },
    });

    const codigos = OrderMapper.toResponse(flagged, {
      withCliente: true,
    }).motivosAtencaoPagamento?.map((motivo) => motivo.codigo);

    expect(codigos).toEqual([
      'VALOR_DIVERGENTE',
      'PAGAMENTO_EXTRA',
      'CONFIRMACAO_REVOGADA',
    ]);
  });

  it('ADMIN: alerta de tipo desconhecido não fica escondido', () => {
    const flagged = order(OrderStatus.PAID, {
      payload: { alertas: ['novo-tipo:tx-1'] },
    });

    const response = OrderMapper.toResponse(flagged, { withCliente: true });

    expect(response.atencaoPagamento).toBe(true);
    expect(response.motivosAtencaoPagamento).toEqual([
      expect.objectContaining({ codigo: 'OUTRO_ALERTA' }),
    ]);
  });

  it('ADMIN sem pendência: lista de motivos vazia', () => {
    expect(
      OrderMapper.toResponse(order(OrderStatus.PAID), { withCliente: true })
        .motivosAtencaoPagamento,
    ).toEqual([]);
  });
});

describe('OrderMapper — prazo, cancelamento e expiração', () => {
  const PRAZO = new Date('2026-12-20T15:00:00Z');
  const historico = (
    ...status: OrderStatus[]
  ): OrderWithRelations['historico'] =>
    status.map((s, index) => ({
      id: index + 1,
      orderId: 5,
      status: s,
      descricao: `interno ${index}`,
      usuario: 'alguem@teste.local',
      createdAt: new Date('2026-12-20T13:00:00Z'),
    }));

  it('cliente e ADMIN: expiraEm, canceladoEm, motivo e podeCancelar (detalhe e lista)', () => {
    const aberto = {
      ...order(OrderStatus.WAITING_PAYMENT, { status: PaymentStatus.PENDING }),
      expiraEm: PRAZO,
      canceladoEm: null,
      motivoCancelamento: null,
    } as OrderWithRelations;

    for (const response of [
      OrderMapper.toResponse(aberto),
      OrderMapper.toSummary(aberto),
      OrderMapper.toResponse(aberto, { withCliente: true }),
    ]) {
      expect(response).toMatchObject({
        expiraEm: PRAZO,
        canceladoEm: null,
        motivoCancelamento: null,
        podeCancelar: true,
      });
    }
  });

  it.each([
    [OrderStatus.PAID, PaymentStatus.PAID],
    [OrderStatus.PROCESSING, PaymentStatus.PAID],
    [OrderStatus.CANCELED, PaymentStatus.PENDING],
    // Inconsistente (pago e ainda aberto): nunca oferece cancelar
    [OrderStatus.WAITING_PAYMENT, PaymentStatus.PAID],
  ])('%s / pagamento %s: podeCancelar false', (status, pagamento) => {
    expect(
      OrderMapper.toResponse(order(status, { status: pagamento })).podeCancelar,
    ).toBe(false);
  });

  it.each([
    [
      'EXPIRACAO',
      'Pedido expirado: o pagamento não foi identificado dentro do prazo.',
    ],
    ['CLIENTE', 'Pedido cancelado por você.'],
    ['MANUAL', 'Pedido cancelado pela loja.'],
  ])(
    'cliente: cancelamento por %s com texto próprio, sem detalhe interno',
    (motivo, texto) => {
      const cancelado = {
        ...order(OrderStatus.CANCELED, { status: PaymentStatus.PENDING }),
        motivoCancelamento: motivo,
        canceladoEm: PRAZO,
        historico: historico(
          OrderStatus.PENDING,
          OrderStatus.CANCELED,
          OrderStatus.CANCELED,
        ),
      } as unknown as OrderWithRelations;

      const cliente = OrderMapper.toResponse(cancelado).historico;

      expect(cliente.map((entry) => entry.descricao)).toEqual([
        'Pedido criado.',
        texto,
        // Alerta interno posterior: só o status
        'Status alterado para "Cancelado".',
      ]);
      expect(JSON.stringify(cliente)).not.toContain('interno');
      // ADMIN vê o texto completo
      expect(
        OrderMapper.toResponse(cancelado, { withCliente: true }).historico[1]
          .descricao,
      ).toBe('interno 1');
    },
  );

  it('ADMIN: pago depois da expiração → motivo próprio (estorno manual)', () => {
    const expirado = {
      ...order(OrderStatus.CANCELED),
      motivoCancelamento: 'EXPIRACAO',
    } as unknown as OrderWithRelations;

    expect(
      OrderMapper.toResponse(expirado, { withCliente: true })
        .motivosAtencaoPagamento,
    ).toEqual([
      {
        codigo: 'PAGO_EM_PEDIDO_EXPIRADO',
        descricao:
          'Pagamento confirmado pela InfinitePay depois da expiração automática do pedido: estorno manual.',
      },
    ]);
  });

  it('ADMIN: expirado sem conseguir conferir o aviso → motivo próprio', () => {
    const expirado = order(OrderStatus.CANCELED, {
      status: PaymentStatus.PENDING,
      payload: { alertas: ['expirado-sem-confirmacao'] },
    });

    expect(
      OrderMapper.toSummary(expirado, { withCliente: true }),
    ).toMatchObject({
      atencaoPagamento: true,
      motivosAtencaoPagamento: [
        expect.objectContaining({ codigo: 'EXPIRADO_SEM_CONFIRMACAO' }),
      ],
    });
  });
});
