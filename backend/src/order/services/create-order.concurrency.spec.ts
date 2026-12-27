import { ConflictException } from '@nestjs/common';
import { PaymentMethod, Prisma, ProductAvailability } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  CONCORRENCIA_PEDIDO,
  CreateOrderService,
  LIMITE_PEDIDOS_MENSAGEM,
  LOCK_CLIENTE_CLASSE,
} from './create-order.service';

// O mapper não é o alvo aqui
jest.mock('../order.mapper', () => ({
  ORDER_INCLUDE: {},
  OrderMapper: { toResponse: jest.fn(() => ({ id: 99 })) },
}));

const deadlock = () =>
  new Prisma.PrismaClientUnknownRequestError(
    'ConnectorError(QueryError(PostgresError { code: "40P01", message: "deadlock detected" }))',
    { clientVersion: 'teste' },
  );

/** Serviço com dependências mínimas: um item pronta entrega no carrinho. */
function makeService(
  $transaction: jest.Mock,
  expireOverdueForUser: jest.Mock = jest.fn(() => Promise.resolve()),
) {
  const item = {
    id: 1,
    productId: 10,
    variantId: 20,
    productSizeId: 30,
    patchId: null,
    personalizacao: false,
    patchNome: null,
    patchNumero: null,
    modoVenda: ProductAvailability.PRONTA_ENTREGA,
    quantidade: 1,
    valorUnitario: 100,
    updatedAt: new Date().toISOString(),
    product: { nome: 'Camisa' },
  };

  const service = new CreateOrderService(
    {
      $transaction,
      // Conferência prévia (antes do frete): sem impedimento
      order: { count: jest.fn(() => Promise.resolve(0)) },
      stock: {
        findMany: jest.fn(() =>
          Promise.resolve([{ variantSizeId: 30, quantidade: 5, reservado: 0 }]),
        ),
      },
    } as unknown as PrismaService,
    {
      execute: jest.fn(() => Promise.resolve({ id: 5, items: [item] })),
    } as never,
    {
      resolve: jest.fn(() =>
        Promise.resolve({ price: { total: 100 }, variantSize: { id: 30 } }),
      ),
      totalOf: (valor: number, quantidade: number) => valor * quantidade,
    } as never,
    {
      findOwned: jest.fn(() => Promise.resolve({ id: 1, cep: '80010000' })),
    } as never,
    {} as never,
    {
      execute: jest.fn(() =>
        Promise.resolve({ resultado: 'CALCULADO', frete: 0 }),
      ),
    } as never,
    { expireOverdueForUser } as never,
  );

  return service;
}

const DTO = { enderecoId: 1, metodoPagamento: PaymentMethod.PIX };
const USUARIO = { id: 7, email: 'cliente@teste.invalid' };

describe('CreateOrderService — conflito de concorrência no checkout', () => {
  it('deadlock: refaz a transação inteira e conclui (sem 500)', async () => {
    const $transaction = jest
      .fn()
      .mockRejectedValueOnce(deadlock())
      .mockResolvedValueOnce({ id: 99 });

    const result = await makeService($transaction).execute(USUARIO, DTO);

    expect(result).toMatchObject({ id: 99, precosAtualizados: false });
    expect($transaction).toHaveBeenCalledTimes(2);
  });

  it('conflito persistente: 409 com mensagem de nova tentativa, após 3 tentativas', async () => {
    const $transaction = jest.fn(() => Promise.reject(deadlock()));

    const resultado = makeService($transaction).execute(USUARIO, DTO);

    await expect(resultado).rejects.toBeInstanceOf(ConflictException);
    await expect(resultado).rejects.toThrow(CONCORRENCIA_PEDIDO);
    expect($transaction).toHaveBeenCalledTimes(3);
  });

  it('409 de estoque não é repetido nem trocado', async () => {
    const estoque = new ConflictException('Camisa: estoque insuficiente.');
    const $transaction = jest.fn(() => Promise.reject(estoque));

    await expect(makeService($transaction).execute(USUARIO, DTO)).rejects.toBe(
      estoque,
    );
    expect($transaction).toHaveBeenCalledTimes(1);
  });

  it('erro inesperado não é repetido', async () => {
    const falha = new Error('falha qualquer');
    const $transaction = jest.fn(() => Promise.reject(falha));

    await expect(makeService($transaction).execute(USUARIO, DTO)).rejects.toBe(
      falha,
    );
    expect($transaction).toHaveBeenCalledTimes(1);
  });
});

describe('CreateOrderService — limite de pedidos abertos', () => {
  /** Transação simulada só até a etapa 0 (limite). */
  function txCom(abertos: number) {
    const tx = {
      $executeRaw: jest.fn(() => Promise.resolve(1)),
      order: { count: jest.fn(() => Promise.resolve(abertos)) },
      // Etapa 1 em diante: interrompe aqui (não é o alvo)
      cartItem: {
        findMany: jest.fn(() => Promise.reject(new Error('etapa 1'))),
      },
    };
    const $transaction = jest.fn((fn: (t: typeof tx) => unknown) => fn(tx));

    return { tx, $transaction };
  }

  it('4º pedido aberto → 409 LIMITE_PEDIDOS_ABERTOS, com a trava do cliente antes da contagem', async () => {
    const { tx, $transaction } = txCom(3);

    const erro = await makeService($transaction)
      .execute(USUARIO, DTO)
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ConflictException);
    expect((erro as ConflictException).getResponse()).toMatchObject({
      statusCode: 409,
      code: 'LIMITE_PEDIDOS_ABERTOS',
      message: LIMITE_PEDIDOS_MENSAGEM,
      limite: 3,
      abertos: 3,
    });

    const [sql] = tx.$executeRaw.mock.calls[0] as unknown as [
      { sql: string; values: unknown[] },
    ];
    expect(sql.sql).toContain('pg_advisory_xact_lock');
    expect(sql.values).toEqual([LOCK_CLIENTE_CLASSE, USUARIO.id]);
    expect(tx.order.count).toHaveBeenCalledWith({
      where: {
        usuarioId: USUARIO.id,
        status: { in: ['PENDING', 'WAITING_PAYMENT'] },
      },
    });
    expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.order.count.mock.invocationCallOrder[0],
    );
    // Não repete: o limite não é conflito de concorrência
    expect($transaction).toHaveBeenCalledTimes(1);
  });

  it('com 2 abertos segue para as etapas seguintes', async () => {
    const { tx, $transaction } = txCom(2);

    await expect(
      makeService($transaction).execute(USUARIO, DTO),
    ).rejects.toThrow('etapa 1');
    expect(tx.cartItem.findMany).toHaveBeenCalled();
  });

  it('expira antes os pedidos vencidos do próprio cliente', async () => {
    const { $transaction } = txCom(0);
    const expirar = jest.fn(() => Promise.resolve());

    await makeService($transaction, expirar)
      .execute(USUARIO, DTO)
      .catch(() => undefined);

    expect(expirar).toHaveBeenCalledWith(USUARIO.id);
    expect(expirar.mock.invocationCallOrder[0]).toBeLessThan(
      $transaction.mock.invocationCallOrder[0],
    );
  });

  it('falha na expiração sob demanda não impede a compra (limite conferido na transação)', async () => {
    const { tx, $transaction } = txCom(0);
    const expirar = jest.fn(() => Promise.reject(new Error('banco ocupado')));

    await expect(
      makeService($transaction, expirar).execute(USUARIO, DTO),
    ).rejects.toThrow('etapa 1');
    expect(tx.order.count).toHaveBeenCalled();
  });
});

describe('CreateOrderService — ordem das travas de estoque', () => {
  it('baixa os tamanhos em ordem crescente de variantSizeId, qualquer que seja a ordem do carrinho', async () => {
    const travados: number[] = [];
    const tx = {
      stock: {
        updateMany: jest.fn(
          ({ where }: { where: { variantSizeId: number } }) => {
            travados.push(where.variantSizeId);
            return Promise.resolve({ count: 1 });
          },
        ),
        findUniqueOrThrow: jest.fn(
          ({ where }: { where: { variantSizeId: number } }) =>
            Promise.resolve({ id: where.variantSizeId * 10, quantidade: 3 }),
        ),
      },
    };
    const line = (variantSizeId: number, quantidade = 1) => ({
      modoVenda: ProductAvailability.PRONTA_ENTREGA,
      quantidade,
      nomeProduto: 'Camisa',
      variantSize: {
        id: variantSizeId,
        estoque: { reservado: 0 },
        size: { nome: 'M' },
      },
    });
    const service = makeService(jest.fn()) as unknown as {
      decreaseStock: (
        tx: unknown,
        lines: unknown[],
        codigo: string,
      ) => Promise<{ quantidade: number }[]>;
    };

    const movements = await service.decreaseStock(
      tx,
      [line(40), line(7), line(25), line(7, 2)],
      'PZM-TESTE',
    );

    expect(travados).toEqual([7, 25, 40]);
    // Linhas do mesmo tamanho somadas numa única baixa
    expect(tx.stock.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ variantSizeId: 7 }) as unknown,
        data: { quantidade: { decrement: 3 } },
      }),
    );
    expect(movements.map((m) => m.quantidade)).toEqual([-3, -1, -1]);
  });
});
