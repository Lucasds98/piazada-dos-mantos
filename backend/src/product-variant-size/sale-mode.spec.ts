import { ProductAvailability } from '@prisma/client';

import {
  availableStock,
  prazoDoModo,
  sizeSaleState,
  splitQuantity,
} from './sale-mode';

const { PRONTA_ENTREGA, SOB_ENCOMENDA } = ProductAvailability;

const estoque = (quantidade: number, reservado = 0) => ({
  quantidade,
  reservado,
});

describe('modo de venda por tamanho (fonte da verdade)', () => {
  describe('sizeSaleState', () => {
    it('com estoque + aceita encomenda → pronta entrega', () => {
      expect(
        sizeSaleState({ aceitaEncomenda: true, estoque: estoque(5) }),
      ).toBe(PRONTA_ENTREGA);
    });

    it('com estoque + não aceita encomenda → pronta entrega', () => {
      expect(
        sizeSaleState({ aceitaEncomenda: false, estoque: estoque(1) }),
      ).toBe(PRONTA_ENTREGA);
    });

    it('sem estoque + aceita encomenda → sob encomenda', () => {
      expect(
        sizeSaleState({ aceitaEncomenda: true, estoque: estoque(0) }),
      ).toBe(SOB_ENCOMENDA);
    });

    it('sem estoque + não aceita encomenda → esgotado', () => {
      expect(
        sizeSaleState({ aceitaEncomenda: false, estoque: estoque(0) }),
      ).toBe('ESGOTADO');
    });

    it('estoque todo reservado conta como sem estoque', () => {
      expect(
        sizeSaleState({ aceitaEncomenda: true, estoque: estoque(3, 3) }),
      ).toBe(SOB_ENCOMENDA);
      expect(
        sizeSaleState({ aceitaEncomenda: false, estoque: estoque(3, 3) }),
      ).toBe('ESGOTADO');
    });

    it('sem registro de estoque = 0', () => {
      expect(availableStock(null)).toBe(0);
      expect(sizeSaleState({ aceitaEncomenda: false, estoque: null })).toBe(
        'ESGOTADO',
      );
    });
  });

  describe('splitQuantity', () => {
    it('quantidade maior que o estoque + aceita encomenda → divide PE + SE', () => {
      expect(
        splitQuantity({ quantidade: 3, livre: 2, aceitaEncomenda: true }),
      ).toEqual({ prontaEntrega: 2, sobEncomenda: 1, faltando: 0 });
    });

    it('não transforma tudo em encomenda quando ainda há unidades físicas', () => {
      expect(
        splitQuantity({ quantidade: 5, livre: 4, aceitaEncomenda: true }),
      ).toEqual({ prontaEntrega: 4, sobEncomenda: 1, faltando: 0 });
    });

    it('cabe no estoque → só pronta entrega', () => {
      expect(
        splitQuantity({ quantidade: 2, livre: 5, aceitaEncomenda: true }),
      ).toEqual({ prontaEntrega: 2, sobEncomenda: 0, faltando: 0 });
    });

    it('sem encomenda e sem estoque suficiente → faltando', () => {
      expect(
        splitQuantity({ quantidade: 3, livre: 2, aceitaEncomenda: false }),
      ).toEqual({ prontaEntrega: 2, sobEncomenda: 0, faltando: 1 });
    });

    it('personalização: tudo sob encomenda, sem consumir estoque', () => {
      expect(
        splitQuantity({
          quantidade: 2,
          livre: 10,
          aceitaEncomenda: true,
          personalizacao: true,
        }),
      ).toEqual({ prontaEntrega: 0, sobEncomenda: 2, faltando: 0 });
    });

    it('personalização sem aceitar encomenda: nada pode ser vendido', () => {
      expect(
        splitQuantity({
          quantidade: 1,
          livre: 10,
          aceitaEncomenda: false,
          personalizacao: true,
        }),
      ).toEqual({ prontaEntrega: 0, sobEncomenda: 0, faltando: 1 });
    });

    it('livre negativo (outras linhas já consumiram) conta como 0', () => {
      expect(
        splitQuantity({ quantidade: 2, livre: -1, aceitaEncomenda: true }),
      ).toEqual({ prontaEntrega: 0, sobEncomenda: 2, faltando: 0 });
    });
  });

  it('prazo aparece só no modo sob encomenda', () => {
    expect(prazoDoModo(SOB_ENCOMENDA, 30)).toBe(30);
    expect(prazoDoModo(PRONTA_ENTREGA, 30)).toBeNull();
  });
});
