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
function setup(calculate: jest.Mock) {
  const $transaction = jest.fn();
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
    { $transaction } as unknown as PrismaService,
    {
      execute: jest.fn(() => Promise.resolve({ id: 5, items: [item] })),
    } as never,
    {
      resolve: jest.fn(() =>
        Promise.resolve({ price: { total: 100 }, variantSize: { id: 30 } }),
      ),
      totalOf: (valor: number, quantidade: number) => valor * quantidade,
    } as never,
    { findOwned: jest.fn(() => Promise.resolve(ADDRESS)) } as never,
    {} as never,
    { execute: calculate } as never,
    { expireOverdueForUser } as never,
  );

  return { service, $transaction, expireOverdueForUser };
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
      const { service, $transaction, expireOverdueForUser } = setup(calculate);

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
      expect(expireOverdueForUser).not.toHaveBeenCalled();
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
