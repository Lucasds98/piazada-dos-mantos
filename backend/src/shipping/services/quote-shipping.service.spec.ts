import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { FindAddressService } from '../../address/services/find-address.service';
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
  let findOwned: jest.Mock;
  let checkCoverage: jest.Mock;
  let service: QuoteShippingService;

  beforeEach(() => {
    findCart = jest.fn();
    resolve = jest.fn().mockResolvedValue({ price: { total: 120 } });
    calculate = jest.fn().mockResolvedValue({ frete: 15 });
    findOwned = jest.fn();
    checkCoverage = jest.fn().mockResolvedValue({ resultado: 'COBERTO' });

    service = new QuoteShippingService(
      { execute: findCart } as unknown as FindCartService,
      {
        resolve,
        totalOf: (unit: number, qty: number) => Number((unit * qty).toFixed(2)),
      } as unknown as CartItemRulesValidator,
      {
        execute: calculate,
        checkCoverage,
      } as unknown as CalculateShippingService,
      { findOwned } as unknown as FindAddressService,
    );
  });

  it('carrinho vazio → 400 (mesma regra do pedido)', async () => {
    findCart.mockResolvedValue({ id: null, items: [] });

    await expect(service.execute(10, '80010000')).rejects.toThrow(
      new BadRequestException('Seu carrinho está vazio.'),
    );
    expect(calculate).not.toHaveBeenCalled();
  });

  it('só com o CEP (carrinho): confere a cobertura e nunca calcula a rota', async () => {
    findCart.mockResolvedValue({ id: 3, items: [item()] });

    await expect(service.execute(10, '80010000')).resolves.toEqual({
      resultado: 'COBERTO',
    });
    expect(checkCoverage).toHaveBeenCalledWith({
      cep: '80010000',
      subtotal: 240,
    });
    expect(calculate).not.toHaveBeenCalled();
    expect(findOwned).not.toHaveBeenCalled();
  });

  it('subtotal recalculado com o preço atual do servidor (não o guardado)', async () => {
    const endereco = { id: 4, cep: '80010000' };
    findOwned.mockResolvedValue(endereco);
    findCart.mockResolvedValue({
      id: 3,
      items: [item(), item({ id: 2, quantidade: 1 })],
    });

    await service.execute(10, '80010000', 4);

    expect(resolve).toHaveBeenCalledTimes(2);
    expect(calculate).toHaveBeenCalledWith({
      cliente: { usuarioId: 10, origem: 'cotacao' },
      cep: '80010000',
      subtotal: 360, // 120 × 2 + 120 × 1
      itens: 3,
      endereco,
    });
  });

  describe('com o endereço do checkout', () => {
    const endereco = { id: 4, cep: '80010000', cidade: 'Curitiba' };

    beforeEach(() => {
      findCart.mockResolvedValue({ id: 3, items: [item()] });
    });

    it('calcula até o endereço do próprio usuário', async () => {
      findOwned.mockResolvedValue(endereco);

      await service.execute(10, '80010000', 4);

      expect(findOwned).toHaveBeenCalledWith(10, 4);
      expect(calculate).toHaveBeenCalledWith(
        expect.objectContaining({ endereco }),
      );
    });

    it('endereço de outro usuário → 404, sem calcular', async () => {
      findOwned.mockRejectedValue(new NotFoundException());

      await expect(service.execute(10, '80010000', 4)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(calculate).not.toHaveBeenCalled();
    });

    it('CEP diferente do endereço gravado → 409, sem calcular', async () => {
      findOwned.mockResolvedValue({ ...endereco, cep: '80020000' });

      await expect(service.execute(10, '80010000', 4)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(calculate).not.toHaveBeenCalled();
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
