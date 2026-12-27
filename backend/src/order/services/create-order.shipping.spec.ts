import {
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PaymentMethod, ProductAvailability } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateOrderService } from './create-order.service';

const ADDRESS = {
  id: 1,
  cep: '80010000',
  endereco: 'Rua XV de Novembro',
  numero: '100',
  bairro: 'Centro',
  cidade: 'Curitiba',
  estado: 'PR',
};
const USUARIO = { id: 7, email: 'cliente@teste.invalid' };
const DTO = { enderecoId: 1, metodoPagamento: PaymentMethod.PIX };

/**
 * Pedido, itens, baixa de estoque, pagamento e limpeza do carrinho acontecem
 * todos dentro de $transaction: sem transação, nada foi gravado.
 */
function setup(
  calculate: jest.Mock,
  { abertos = 0, livre = 5, aceitaEncomenda = false } = {},
) {
  const $transaction = jest.fn();
  const count = jest.fn(() => Promise.resolve(abertos));
  const expireOverdueForUser = jest.fn(() => Promise.resolve());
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
      order: { count },
      stock: {
        findMany: jest.fn(() =>
          Promise.resolve([
            { variantSizeId: 30, quantidade: livre, reservado: 0 },
          ]),
        ),
      },
    } as unknown as PrismaService,
    {
      execute: jest.fn(() => Promise.resolve({ id: 5, items: [item] })),
    } as never,
    {
      resolve: jest.fn(() =>
        Promise.resolve({
          price: { total: 100 },
          variant: { prazoDias: 30 },
          variantSize: { id: 30, aceitaEncomenda, size: { nome: 'M' } },
        }),
      ),
      totalOf: (valor: number, quantidade: number) => valor * quantidade,
    } as never,
    { findOwned: jest.fn(() => Promise.resolve(ADDRESS)) } as never,
    {} as never,
    { execute: calculate } as never,
    { expireOverdueForUser } as never,
  );

  return { service, $transaction, expireOverdueForUser, count };
}

describe('CreateOrderService — sem frete calculado não há pedido', () => {
  it.each(['A_COMBINAR', 'OUTRA_CIDADE'])(
    '%s → 409 FRETE_NAO_CALCULADO; nenhuma transação (pedido, estoque, pagamento)',
    async (resultado) => {
      const calculate = jest.fn(() =>
        Promise.resolve({
          resultado,
          mensagem: 'Combine o frete.',
          frete: null,
          total: null,
        }),
      );
      const { service, $transaction } = setup(calculate);

      const error = await service
        // Mesmo com um total "confirmado" enviado à mão
        .execute(USUARIO, { ...DTO, totalEsperado: 100 })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toEqual({
        statusCode: 409,
        code: 'FRETE_NAO_CALCULADO',
        resultado,
        message: 'Combine o frete.',
      });
      expect($transaction).not.toHaveBeenCalled();
    },
  );

  it('rota indisponível → 503 e nenhuma transação', async () => {
    const { service, $transaction } = setup(
      jest.fn().mockRejectedValue(new ServiceUnavailableException('rota')),
    );

    await expect(service.execute(USUARIO, DTO)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect($transaction).not.toHaveBeenCalled();
  });

  it('limite de consultas atingido → 429 e nenhuma transação', async () => {
    const calculate = jest
      .fn()
      .mockRejectedValue(new HttpException('limite', 429));
    const { service, $transaction } = setup(calculate);

    await expect(service.execute(USUARIO, DTO)).rejects.toMatchObject({
      status: 429,
    });
    expect($transaction).not.toHaveBeenCalled();
  });

  it('a rota é calculada até o endereço completo do pedido', async () => {
    const calculate = jest
      .fn()
      .mockRejectedValue(new ServiceUnavailableException('rota'));

    await setup(calculate)
      .service.execute(USUARIO, DTO)
      .catch(() => null);

    expect(calculate).toHaveBeenCalledWith({
      cliente: { usuarioId: USUARIO.id, origem: 'pedido' },
      cep: '80010000',
      subtotal: 100,
      itens: 1,
      endereco: ADDRESS,
    });
  });
});

/** A rota é paga: o que já impede o pedido é recusado antes de consultá-la. */
describe('CreateOrderService — conferências antes do frete', () => {
  const calculado = () =>
    jest.fn(() => Promise.resolve({ resultado: 'CALCULADO', frete: 10 }));

  it.each([
    ['limite de pedidos abertos', { abertos: 3 }, 'LIMITE_PEDIDOS_ABERTOS'],
    [
      'estoque acabou e aceita encomenda',
      { livre: 0, aceitaEncomenda: true },
      'MODO_ALTERADO',
    ],
    ['estoque acabou, sem encomenda', { livre: 0 }, undefined],
  ])('%s → 409 sem calcular o frete', async (_caso, estado, code) => {
    const calculate = calculado();
    const { service, $transaction } = setup(calculate, estado);

    const error = await service.execute(USUARIO, DTO).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect(
      ((error as ConflictException).getResponse() as { code?: string }).code,
    ).toBe(code);
    expect(calculate).not.toHaveBeenCalled();
    expect($transaction).not.toHaveBeenCalled();
  });

  it('conversão confirmada pelo cliente: calcula o frete uma vez e segue', async () => {
    const calculate = calculado();
    const { service, $transaction } = setup(calculate, {
      livre: 0,
      aceitaEncomenda: true,
    });
    $transaction.mockRejectedValue(new ConflictException('gravação'));

    await expect(
      service.execute(USUARIO, {
        ...DTO,
        conversoesConfirmadas: [{ itemId: 1, quantidadeEncomenda: 1 }],
      }),
    ).rejects.toThrow('gravação');
    expect(calculate).toHaveBeenCalledTimes(1);
    expect($transaction).toHaveBeenCalledTimes(1);
  });

  it('ordem: expira vencidos → conta abertos → frete → transação', async () => {
    const calculate = calculado();
    const { service, $transaction, expireOverdueForUser, count } =
      setup(calculate);
    $transaction.mockRejectedValue(new ConflictException('gravação'));

    await service.execute(USUARIO, DTO).catch(() => null);

    const ordem = [expireOverdueForUser, count, calculate, $transaction].map(
      (mock) => mock.mock.invocationCallOrder[0],
    );

    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
  });
});
