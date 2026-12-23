import { NotFoundException } from '@nestjs/common';
import { OrderStatus, PerfilUsuario, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { FindOrderService } from './find-order.service';

const CUSTOMER = { id: 10, perfil: PerfilUsuario.CUSTOMER };
const ADMIN = { id: 20, perfil: PerfilUsuario.ADMIN };

/** Pedido gravado (snapshot), como o Prisma devolve com ORDER_INCLUDE. */
function orderRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    codigo: 'PZM-20261002-AB12',
    usuarioId: 10,
    enderecoId: 7,
    subtotal: new Prisma.Decimal('320.00'),
    desconto: new Prisma.Decimal('0'),
    frete: new Prisma.Decimal('0'),
    total: new Prisma.Decimal('320.00'),
    status: 'PENDING',
    expiraEm: new Date('2026-10-02T14:00:00Z'),
    canceladoEm: null,
    motivoCancelamento: null,
    observacao: null,
    codigoRastreio: null,
    transportadora: null,
    previsaoEntrega: null,
    codigoAcompanhamento: 'PIAZADA#7K4M9X',
    acompanhamento: [
      {
        id: 1,
        orderId: 1,
        evento: 'COMPRA_CONFIRMADA',
        observacao: null,
        registradoPor: null,
        createdAt: new Date('2026-10-02T12:00:00Z'),
        updatedAt: new Date('2026-10-02T12:00:00Z'),
      },
    ],
    entregaDestinatario: 'Lucas Teste',
    entregaCpf: '52998224725',
    entregaTelefone: '41999998888',
    entregaCep: '80010-000',
    entregaEndereco: 'Rua XV de Novembro',
    entregaNumero: '100',
    entregaComplemento: 'Apto 12',
    entregaBairro: 'Centro',
    entregaCidade: 'Curitiba',
    entregaEstado: 'PR',
    entregaPais: 'Brasil',
    createdAt: new Date('2026-10-02T12:00:00Z'),
    updatedAt: new Date('2026-10-02T12:00:00Z'),
    usuario: { id: 10, nome: 'Lucas', email: 'lucas@teste.local' },
    itens: [
      {
        id: 100,
        orderId: 1,
        productId: 6,
        variantId: 17,
        productSizeId: 15,
        nomeProduto: 'Athletico Paranaense 23/24 I',
        variante: 'Torcedor · Manga comprida',
        tamanho: 'M',
        sku: 'CAP-M',
        imagem: '/images/x.jpg',
        quantidade: 2,
        precoUnitario: new Prisma.Decimal('160.00'),
        subtotal: new Prisma.Decimal('320.00'),
        patchId: null,
        nomePatch: 'Libertadores',
        precoPatch: new Prisma.Decimal('25.00'),
        personalizacao: true,
        patchNome: 'LUCAS',
        patchNumero: '10',
        prazoDias: 30,
      },
    ],
    historico: [
      {
        id: 1,
        orderId: 1,
        status: 'PENDING',
        descricao: 'Pedido criado.',
        usuario: 'lucas@teste.local',
        createdAt: new Date('2026-10-02T12:00:00Z'),
      },
    ],
    pagamento: {
      id: 3,
      orderId: 1,
      metodo: 'PIX',
      status: 'PENDING',
      valor: new Prisma.Decimal('320.00'),
    },
    ...overrides,
  };
}

describe('FindOrderService', () => {
  let prisma: {
    order: { findMany: jest.Mock; count: jest.Mock; findFirst: jest.Mock };
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
  };
  let service: FindOrderService;

  beforeEach(() => {
    prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([orderRow()]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(orderRow()),
      },
      $transaction: jest.fn((operations: Promise<unknown>[]) =>
        Promise.all(operations),
      ),
      // Pedidos com pagamento que exige atenção: ids 31 e 32
      $queryRaw: jest.fn((sql: { sql: string }) =>
        Promise.resolve(
          sql.sql.includes('count(*)')
            ? [{ total: 2 }]
            : [{ id: 31 }, { id: 32 }],
        ),
      ),
    };

    service = new FindOrderService(prisma as unknown as PrismaService);
  });

  const whereOf = (mock: jest.Mock) =>
    (mock.mock.calls[0] as [{ where: Record<string, unknown> }])[0].where;

  describe('listagem', () => {
    it('CUSTOMER: filtra pelo usuário do token', async () => {
      await service.findAll(CUSTOMER);

      expect(whereOf(prisma.order.findMany)).toEqual({ usuarioId: 10 });
      expect(whereOf(prisma.order.count)).toEqual({ usuarioId: 10 });
    });

    it('ADMIN: sem filtro de usuário (todos os pedidos)', async () => {
      await service.findAll(ADMIN);

      expect(whereOf(prisma.order.findMany)).toEqual({});
    });

    it('mais recentes primeiro (desempate por id)', async () => {
      await service.findAll(CUSTOMER);

      expect(
        (prisma.order.findMany.mock.calls[0] as [{ orderBy: unknown }])[0]
          .orderBy,
      ).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    });

    it('pronto para paginação (skip/take repassados; sem eles, tudo)', async () => {
      await service.findAll(CUSTOMER, { skip: 20, take: 10 });

      expect(
        (prisma.order.findMany.mock.calls[0] as [Record<string, unknown>])[0],
      ).toMatchObject({
        skip: 20,
        take: 10,
      });
    });

    it('resumo com totais, itens enxutos e pagamento; cliente só para ADMIN', async () => {
      const customer = await service.findAll(CUSTOMER);
      const admin = await service.findAll(ADMIN);

      expect(customer).toEqual({
        total: 1,
        items: [
          {
            id: 1,
            codigo: 'PZM-20261002-AB12',
            status: 'PENDING',
            subtotal: 320,
            desconto: 0,
            frete: 0,
            total: 320,
            quantidadeItens: 2,
            itens: [
              {
                id: 100,
                nomeProduto: 'Athletico Paranaense 23/24 I',
                variante: 'Torcedor · Manga comprida',
                tamanho: 'M',
                imagem: '/images/x.jpg',
                quantidade: 2,
              },
            ],
            entrega: { cidade: 'Curitiba', estado: 'PR' },
            pagamento: { metodo: 'PIX', status: 'PENDING' },
            // Prazo de pagamento e cancelamento pelo cliente
            expiraEm: new Date('2026-10-02T14:00:00Z'),
            canceladoEm: null,
            motivoCancelamento: null,
            podeCancelar: true,
            codigoAcompanhamento: 'PIAZADA#7K4M9X',
            acompanhamentoAtual: {
              evento: 'COMPRA_CONFIRMADA',
              rotulo: 'Compra confirmada',
              createdAt: new Date('2026-10-02T12:00:00Z'),
            },
            temRastreio: false,
            createdAt: new Date('2026-10-02T12:00:00Z'),
          },
        ],
      });
      expect(customer.items[0]).not.toHaveProperty('cliente');
      expect(admin.items[0]).toMatchObject({
        cliente: { id: 10, nome: 'Lucas', email: 'lucas@teste.local' },
      });
    });
  });

  describe('consulta', () => {
    it('CUSTOMER: busca restrita ao próprio usuário', async () => {
      await service.findOne(CUSTOMER, 1);

      expect(whereOf(prisma.order.findFirst)).toEqual({ id: 1, usuarioId: 10 });
    });

    it('ADMIN: qualquer pedido', async () => {
      await service.findOne(ADMIN, 1);

      expect(whereOf(prisma.order.findFirst)).toEqual({ id: 1 });
    });

    it('inexistente ou de outro usuário → 404', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(service.findOne(CUSTOMER, 999)).rejects.toThrow(
        new NotFoundException('Pedido não encontrado.'),
      );
    });

    it('resposta completa a partir do snapshot (sem recalcular)', async () => {
      const order = await service.findOne(CUSTOMER, 1);

      expect(order).toMatchObject({
        codigo: 'PZM-20261002-AB12',
        status: 'PENDING',
        subtotal: 320,
        total: 320,
        entrega: {
          destinatario: 'Lucas Teste',
          endereco: 'Rua XV de Novembro',
          numero: '100',
          cidade: 'Curitiba',
          estado: 'PR',
          cep: '80010-000',
        },
        itens: [
          {
            nomeProduto: 'Athletico Paranaense 23/24 I',
            sku: 'CAP-M',
            precoUnitario: 160,
            subtotal: 320,
            patchId: null,
            nomePatch: 'Libertadores',
            precoPatch: 25,
            personalizacao: true,
            patchNome: 'LUCAS',
            patchNumero: '10',
            prazoDias: 30,
          },
        ],
        historico: [{ status: 'PENDING', descricao: 'Pedido criado.' }],
        pagamento: { metodo: 'PIX', status: 'PENDING', valor: 320 },
      });
      expect(order).not.toHaveProperty('cliente');
      expect(order).not.toHaveProperty('usuarioId');
    });

    it('acompanhamento resolvido (código, atual e etapas), sem expor quem registrou', async () => {
      prisma.order.findFirst.mockResolvedValue(
        orderRow({
          acompanhamento: [
            {
              id: 1,
              orderId: 1,
              evento: 'COMPRA_CONFIRMADA',
              observacao: null,
              registradoPor: null,
              createdAt: new Date('2026-10-02T12:00:00Z'),
              updatedAt: new Date('2026-10-02T12:00:00Z'),
            },
            {
              id: 2,
              orderId: 1,
              evento: 'DESPACHADO',
              observacao: 'Saiu do depósito.',
              registradoPor: 'admin@teste.local',
              createdAt: new Date('2026-10-03T09:00:00Z'),
              updatedAt: new Date('2026-10-03T09:00:00Z'),
            },
          ],
        }),
      );

      const order = await service.findOne(CUSTOMER, 1);

      expect(order.acompanhamento.codigo).toBe('PIAZADA#7K4M9X');
      expect(order.acompanhamento.atual).toMatchObject({
        evento: 'DESPACHADO',
        rotulo: 'Pedido despachado',
        frase: 'Seu pedido foi despachado',
        observacao: 'Saiu do depósito.',
      });
      // Etapas puladas (validação, produção) não aparecem
      expect(
        order.acompanhamento.etapas.map((etapa) => [
          etapa.evento,
          etapa.estado,
        ]),
      ).toEqual([
        ['COMPRA_CONFIRMADA', 'concluida'],
        ['DESPACHADO', 'atual'],
        ['CHEGOU_BRASIL', 'futura'],
        ['EM_CURITIBA', 'futura'],
        ['SAIU_PARA_ENTREGA', 'futura'],
        ['ENTREGUE', 'futura'],
      ]);
      expect(JSON.stringify(order)).not.toContain('admin@teste.local');
      // Rastreio da transportadora continua separado
      expect(order.codigoRastreio).toBeNull();
    });
  });

  describe('visão do ADMIN (ações e responsável)', () => {
    it('ADMIN recebe acoes calculadas pelo backend e registradoPor nas etapas', async () => {
      prisma.order.findFirst.mockResolvedValue(
        orderRow({
          status: 'PAID',
          acompanhamento: [
            {
              id: 1,
              orderId: 1,
              evento: 'COMPRA_CONFIRMADA',
              observacao: null,
              registradoPor: null,
              createdAt: new Date('2026-10-02T12:00:00Z'),
              updatedAt: new Date('2026-10-02T12:00:00Z'),
            },
            {
              id: 2,
              orderId: 1,
              evento: 'DESPACHADO',
              observacao: null,
              registradoPor: 'admin@teste.local',
              createdAt: new Date('2026-10-03T12:00:00Z'),
              updatedAt: new Date('2026-10-03T12:00:00Z'),
            },
          ],
        }),
      );

      const order = (await service.findOne(ADMIN, 1)) as unknown as {
        acoes: unknown;
        acompanhamento: { atual: { registradoPor: string | null } };
      };

      expect(order.acoes).toEqual({
        statusPermitidos: ['PROCESSING'],
        podeRegistrarEtapa: true,
        podeCorrigirUltima: true,
      });
      expect(order.acompanhamento.atual.registradoPor).toBe(
        'admin@teste.local',
      );
    });

    it('cancelado ou entregue: sem próximas etapas nem status', async () => {
      prisma.order.findFirst.mockResolvedValue(
        orderRow({ status: 'CANCELED' }),
      );

      const order = (await service.findOne(ADMIN, 1)) as unknown as {
        acoes: { statusPermitidos: string[]; podeRegistrarEtapa: boolean };
      };

      expect(order.acoes).toMatchObject({
        statusPermitidos: [],
        podeRegistrarEtapa: false,
      });
    });

    it('CUSTOMER não recebe acoes nem registradoPor', async () => {
      const order = await service.findOne(CUSTOMER, 1);

      expect(order).not.toHaveProperty('acoes');
      expect(JSON.stringify(order)).not.toContain('registradoPor');
    });

    it('lista: temRastreio quando há transportadora ou código', async () => {
      prisma.order.findMany.mockResolvedValue([
        orderRow({ codigoRastreio: 'AA123456789BR' }),
      ]);

      const { items } = await service.findAll(ADMIN);

      expect(items[0]).toMatchObject({ temRastreio: true });
    });
  });

  describe('filtros e paginação (GET /orders)', () => {
    it('sem pagina/porPagina: lista completa, sem campos de paginação', async () => {
      const result = await service.list(CUSTOMER, {});

      expect(result).toEqual({
        items: expect.any(Array) as unknown[],
        total: 1,
      });
      expect(
        (prisma.order.findMany.mock.calls[0] as [Record<string, unknown>])[0],
      ).toMatchObject({ skip: undefined, take: undefined });
    });

    it('pagina/porPagina → skip/take e totais', async () => {
      prisma.order.count.mockResolvedValue(45);

      const result = await service.list(ADMIN, { pagina: 3, porPagina: 20 });

      expect(
        (prisma.order.findMany.mock.calls[0] as [Record<string, unknown>])[0],
      ).toMatchObject({ skip: 40, take: 20 });
      expect(result).toMatchObject({
        total: 45,
        pagina: 3,
        porPagina: 20,
        totalPaginas: 3,
      });
    });

    it('paginada: opções dos filtros vêm do backend (status e etapas)', async () => {
      const result = (await service.list(ADMIN, { pagina: 1 })) as {
        filtros: {
          status: { value: string; label: string }[];
          etapas: { value: string; label: string }[];
        };
      };

      expect(result.filtros.status).toContainEqual({
        value: 'WAITING_PAYMENT',
        label: 'Aguardando pagamento',
      });
      expect(result.filtros.status).toHaveLength(8);
      expect(result.filtros.etapas[0]).toEqual({
        value: 'COMPRA_CONFIRMADA',
        label: 'Compra confirmada',
      });
      expect(result.filtros.etapas).toHaveLength(9);
    });

    it('ADMIN: atencaoPagamento filtra pelos pedidos que exigem tratamento manual', async () => {
      await service.list(ADMIN, { pagina: 1, atencaoPagamento: true });

      const sql = (prisma.$queryRaw.mock.calls[0] as [{ sql: string }])[0].sql;
      // Mesmo critério do mapper: pago em cancelado ou alerta registrado
      expect(sql).toContain(`o.status = 'CANCELED' AND p.status = 'PAID'`);
      expect(sql).toContain(`jsonb_array_length(p.payload -> 'alertas') > 0`);
      expect(whereOf(prisma.order.findMany)).toEqual({
        AND: [{}, { id: { in: [31, 32] } }],
      });
    });

    it('ADMIN paginado: total de pedidos que exigem atenção, independente dos filtros', async () => {
      const result = await service.list(ADMIN, {
        pagina: 1,
        status: OrderStatus.PENDING,
      });

      expect(result).toMatchObject({ atencaoPagamentoTotal: 2 });
      expect(whereOf(prisma.order.findMany)).toEqual({
        AND: [{}, { status: OrderStatus.PENDING }],
      });
    });

    it('CUSTOMER: filtro e total de atenção são ignorados (nada é consultado)', async () => {
      const result = await service.list(CUSTOMER, {
        pagina: 1,
        atencaoPagamento: true,
      });

      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('atencaoPagamentoTotal');
      expect(whereOf(prisma.order.findMany)).toEqual({
        usuarioId: CUSTOMER.id,
      });
    });

    it('só pagina: 20 por página; total 0 → 1 página', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.findMany.mockResolvedValue([]);

      const result = await service.list(ADMIN, { pagina: 1 });

      expect(result).toMatchObject({ porPagina: 20, totalPaginas: 1 });
    });

    it('CUSTOMER: filtros nunca afrouxam o escopo do dono', async () => {
      await service.list(CUSTOMER, {
        status: 'PENDING',
        busca: 'lucas',
      });

      const where = whereOf(prisma.order.findMany) as {
        AND: Record<string, unknown>[];
      };

      expect(where.AND[0]).toEqual({ usuarioId: 10 });
      expect(where.AND).toContainEqual({ status: 'PENDING' });
      // Busca do cliente: só códigos (nome/e-mail é coisa do ADMIN)
      expect(JSON.stringify(where.AND[2])).not.toContain('usuario');
      expect(whereOf(prisma.order.count)).toEqual(where);
    });

    it('ADMIN: busca em código, PIAZADA#, nome e e-mail (sem diferenciar maiúsculas)', async () => {
      await service.list(ADMIN, { busca: 'Lucas' });

      const contains = { contains: 'Lucas', mode: 'insensitive' };

      expect(whereOf(prisma.order.findMany)).toEqual({
        AND: [
          {},
          {
            OR: [
              { codigo: contains },
              { codigoAcompanhamento: contains },
              { usuario: { nome: contains } },
              { usuario: { email: contains } },
            ],
          },
        ],
      });
    });

    it('etapa = evento atual: tem o evento e nenhum posterior', async () => {
      await service.list(ADMIN, { etapa: 'EM_PRODUCAO' });

      const where = whereOf(prisma.order.findMany) as {
        AND: {
          acompanhamento: { some: unknown; none: { evento: { in: string[] } } };
        }[];
      };
      const filtro = where.AND[1].acompanhamento;

      expect(filtro.some).toEqual({ evento: 'EM_PRODUCAO' });
      expect(filtro.none.evento.in).toEqual([
        'DESPACHADO',
        'CHEGOU_BRASIL',
        'EM_CURITIBA',
        'SAIU_PARA_ENTREGA',
        'ENTREGUE',
      ]);
    });

    it('etapa final (ENTREGUE): sem lista de posteriores', async () => {
      await service.list(ADMIN, { etapa: 'ENTREGUE' });

      const where = whereOf(prisma.order.findMany) as {
        AND: { acompanhamento: Record<string, unknown> }[];
      };

      expect(where.AND[1].acompanhamento).toEqual({
        some: { evento: 'ENTREGUE' },
      });
    });
  });

  describe('histórico de status', () => {
    const comHistorico = () =>
      orderRow({
        status: 'CANCELED',
        historico: [
          {
            id: 1,
            orderId: 1,
            status: 'PENDING',
            descricao: 'Pedido criado.',
            usuario: 'lucas@teste.local',
            createdAt: new Date('2026-10-02T12:00:00Z'),
          },
          {
            id: 2,
            orderId: 1,
            status: 'CANCELED',
            descricao:
              'Status alterado de "Pendente" para "Cancelado". Cliente pediu por telefone (nota interna).',
            usuario: 'admin@teste.local',
            createdAt: new Date('2026-10-03T12:00:00Z'),
          },
        ],
      });

    it('ADMIN: descrição completa e quem alterou', async () => {
      prisma.order.findFirst.mockResolvedValue(comHistorico());

      const order = await service.findOne(ADMIN, 1);

      expect(order.historico).toEqual([
        expect.objectContaining({
          status: 'PENDING',
          descricao: 'Pedido criado.',
          usuario: 'lucas@teste.local',
        }),
        expect.objectContaining({
          status: 'CANCELED',
          usuario: 'admin@teste.local',
          descricao: expect.stringContaining('nota interna') as string,
        }),
      ]);
    });

    it('CUSTOMER: só o fato, sem observação interna nem responsável', async () => {
      prisma.order.findFirst.mockResolvedValue(comHistorico());

      const order = await service.findOne(CUSTOMER, 1);

      expect(order.historico).toEqual([
        {
          id: 1,
          status: 'PENDING',
          descricao: 'Pedido criado.',
          createdAt: new Date('2026-10-02T12:00:00Z'),
        },
        {
          id: 2,
          status: 'CANCELED',
          descricao: 'Status alterado para "Cancelado".',
          createdAt: new Date('2026-10-03T12:00:00Z'),
        },
      ]);
      expect(JSON.stringify(order)).not.toContain('nota interna');
      expect(JSON.stringify(order)).not.toContain('admin@teste.local');
    });

    it('ADMIN: ações sem "Pago" (só a confirmação do pagamento o define)', async () => {
      const order = await service.findOne(ADMIN, 1);

      expect(order.acoes?.statusPermitidos).toEqual([
        'WAITING_PAYMENT',
        'CANCELED',
      ]);
    });
  });
});
