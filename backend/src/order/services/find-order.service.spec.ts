import { NotFoundException } from '@nestjs/common';
import { PerfilUsuario, Prisma } from '@prisma/client';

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
});
