import { BadRequestException, ConflictException } from '@nestjs/common';

import { FindCartService } from '../../cart/services/find-cart.service';
import { CartItemRulesValidator } from '../../cart/validators/cart-item-rules.validator';
import { CalculateShippingService } from './calculate-shipping.service';
import { QuoteShippingService } from './quote-shipping.service';

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  productId: 6,
  variantId: 17,
  productSizeId: 15,
  patchId: null,
  personalizacao: false,
  patchNome: null,
  patchNumero: null,
  quantidade: 2,
  // valor guardado no carrinho (pode estar desatualizado)
  valorUnitario: 1,
  product: { nome: 'Camisa A' },
  ...overrides,
});

describe('QuoteShippingService', () => {
  let findCart: jest.Mock;
  let resolve: jest.Mock;
  let calculate: jest.Mock;
  let service: QuoteShippingService;

  beforeEach(() => {
    findCart = jest.fn();
    resolve = jest.fn().mockResolvedValue({ price: { total: 120 } });
    calculate = jest.fn().mockResolvedValue({ frete: 15 });

    service = new QuoteShippingService(
      { execute: findCart } as unknown as FindCartService,
      {
        resolve,
        totalOf: (unit: number, qty: number) => Number((unit * qty).toFixed(2)),
      } as unknown as CartItemRulesValidator,
      { execute: calculate } as unknown as CalculateShippingService,
    );
  });

  it('carrinho vazio → 400 (mesma regra do pedido)', async () => {
    findCart.mockResolvedValue({ id: null, items: [] });

    await expect(service.execute(10, '80010000')).rejects.toThrow(
      new BadRequestException('Seu carrinho está vazio.'),
    );
    expect(calculate).not.toHaveBeenCalled();
  });

  it('subtotal recalculado com o preço atual do servidor (não o guardado)', async () => {
    findCart.mockResolvedValue({
      id: 3,
      items: [item(), item({ id: 2, quantidade: 1 })],
    });

    await service.execute(10, '80010000');

    expect(resolve).toHaveBeenCalledTimes(2);
    expect(calculate).toHaveBeenCalledWith({
      cep: '80010000',
      subtotal: 360, // 120 × 2 + 120 × 1
      itens: 3,
    });
  });

  it('item inválido → erro com o nome do produto (como no pedido)', async () => {
    findCart.mockResolvedValue({ id: 3, items: [item()] });
    resolve.mockRejectedValue(
      new ConflictException('Esta oferta não está disponível.'),
    );

    await expect(service.execute(10, '80010000')).rejects.toThrow(
      'Camisa A: Esta oferta não está disponível.',
    );
    expect(calculate).not.toHaveBeenCalled();
  });

  it('produto removido do catálogo → 409', async () => {
    findCart.mockResolvedValue({
      id: 3,
      items: [item({ productId: null })],
    });

    await expect(service.execute(10, '80010000')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
