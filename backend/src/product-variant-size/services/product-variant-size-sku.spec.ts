import { ConflictException } from '@nestjs/common';

import {
  PrismaMock,
  asPrismaService,
  createPrismaMock,
} from '../../product/services/product-variant.test-utils';
import { StockMovementService } from '../../stock/services/stock-movement.service';
import { CreateProductVariantSizeService } from './create-product-variant-size.service';
import { UpdateProductVariantSizeService } from './update-product-variant-size.service';

interface SizeWhere {
  variantId?: number;
  sku?: string;
  id?: number | { not: number };
}

/**
 * Tamanhos já cadastrados (simulados):
 *   variante 7 → id 30 (P, SKU "CAP-P")  e id 31 (M, SKU "CAP-M")
 *   variante 8 → id 40 (P, SKU "OUTRA-P")
 */
const EXISTING = [
  { id: 30, variantId: 7, sizeId: 1, sku: 'CAP-P' },
  { id: 31, variantId: 7, sizeId: 2, sku: 'CAP-M' },
  { id: 40, variantId: 8, sizeId: 1, sku: 'OUTRA-P' },
];

function matches(row: (typeof EXISTING)[number], where: SizeWhere) {
  if (where.variantId !== undefined && row.variantId !== where.variantId) {
    return false;
  }
  if (where.sku !== undefined && row.sku !== where.sku) return false;
  if (typeof where.id === 'object' && row.id === where.id.not) return false;
  if (typeof where.id === 'number' && row.id !== where.id) return false;
  return true;
}

describe('SKU do tamanho: único somente dentro da mesma variante', () => {
  let prisma: PrismaMock;

  beforeEach(() => {
    prisma = createPrismaMock();

    // Busca de conflito de SKU (e de tamanho, no update) sobre os dados acima
    prisma.productVariantSize.findFirst.mockImplementation(
      ({ where }: { where: SizeWhere }) =>
        Promise.resolve(EXISTING.find((row) => matches(row, where)) ?? null),
    );
  });

  function skuLookups() {
    const calls = prisma.productVariantSize.findFirst.mock.calls as [
      { where: SizeWhere },
    ][];

    return calls.map(([args]) => args.where).filter((where) => where.sku);
  }

  describe('criação', () => {
    let service: CreateProductVariantSizeService;

    beforeEach(() => {
      service = new CreateProductVariantSizeService(asPrismaService(prisma), {
        apply: jest.fn(),
      } as unknown as StockMovementService);

      prisma.productVariant.findFirst.mockResolvedValue({
        id: 8,
        product: { tipo: null },
      });
      prisma.size.findUnique.mockResolvedValue({
        id: 2,
        grade: 'ADULTO',
        ativo: true,
      });
      // 1ª chamada: tamanho já vinculado? (não) | depois: retorno final
      prisma.productVariantSize.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({ id: 50 });
      prisma.productVariantSize.create.mockResolvedValue({ id: 50 });
      prisma.stock.create.mockResolvedValue({ id: 9 });
    });

    it('permite o mesmo SKU em outra variante', async () => {
      // "CAP-M" existe na variante 7; aqui é a variante 8
      await service.execute(6, 8, { sizeId: 2, sku: 'CAP-M' });

      expect(prisma.productVariantSize.create).toHaveBeenCalledWith({
        data: { variantId: 8, sizeId: 2, sku: 'CAP-M', aceitaEncomenda: false },
      });
    });

    it('bloqueia o mesmo SKU em outro tamanho da mesma variante (409)', async () => {
      prisma.productVariant.findFirst.mockResolvedValue({
        id: 7,
        product: { tipo: null },
      });

      // "CAP-P" já é do tamanho P da variante 7; aqui seria o tamanho G
      await expect(
        service.execute(6, 7, { sizeId: 3, sku: 'CAP-P' }),
      ).rejects.toThrow(
        new ConflictException(
          'Já existe um tamanho com este SKU nesta oferta.',
        ),
      );
      expect(prisma.productVariantSize.create).not.toHaveBeenCalled();
    });

    it('permite tamanho sem SKU', async () => {
      await service.execute(6, 8, { sizeId: 2 });

      expect(skuLookups()).toHaveLength(0);
      expect(prisma.productVariantSize.create).toHaveBeenCalledWith({
        data: {
          variantId: 8,
          sizeId: 2,
          sku: undefined,
          aceitaEncomenda: false,
        },
      });
    });

    it('a busca de conflito é sempre filtrada pela variante', async () => {
      await service.execute(6, 8, { sizeId: 2, sku: 'NOVO' });

      expect(skuLookups()).toEqual([{ variantId: 8, sku: 'NOVO' }]);
    });

    it('continua bloqueando o mesmo tamanho duas vezes na variante', async () => {
      prisma.productVariantSize.findUnique.mockReset();
      prisma.productVariantSize.findUnique.mockResolvedValueOnce({ id: 40 });

      await expect(
        service.execute(6, 8, { sizeId: 1, sku: 'QUALQUER' }),
      ).rejects.toThrow('Este tamanho já está vinculado à variante.');
    });
  });

  describe('edição', () => {
    let service: UpdateProductVariantSizeService;

    /** Faz a 1ª busca (o próprio tamanho) devolver o registro editado. */
    function editing(row: { id: number; variantId: number; sku: string }) {
      prisma.productVariantSize.findFirst.mockImplementationOnce(() =>
        Promise.resolve({ ...row, estoque: { id: 5, quantidade: 1 } }),
      );
    }

    beforeEach(() => {
      service = new UpdateProductVariantSizeService(asPrismaService(prisma), {
        apply: jest.fn(),
      } as unknown as StockMovementService);
      prisma.productVariantSize.findUnique.mockResolvedValue({ id: 30 });
    });

    it('bloqueia trocar para um SKU usado em outro tamanho da mesma variante (409)', async () => {
      editing({ id: 31, variantId: 7, sku: 'CAP-M' });

      await expect(service.execute(6, 7, 31, { sku: 'CAP-P' })).rejects.toThrow(
        'Já existe um tamanho com este SKU nesta oferta.',
      );
      expect(prisma.productVariantSize.update).not.toHaveBeenCalled();
    });

    it('permite trocar para um SKU que só existe em outra variante', async () => {
      editing({ id: 31, variantId: 7, sku: 'CAP-M' });

      await service.execute(6, 7, 31, { sku: 'OUTRA-P' });

      expect(prisma.productVariantSize.update).toHaveBeenCalledWith({
        where: { id: 31 },
        data: { sku: 'OUTRA-P' },
      });
    });

    it('manter o próprio SKU não gera conflito', async () => {
      editing({ id: 30, variantId: 7, sku: 'CAP-P' });

      await service.execute(6, 7, 30, { sku: 'CAP-P' });

      expect(skuLookups()).toHaveLength(0);
    });

    it('a busca de conflito exclui o próprio tamanho e filtra pela variante', async () => {
      editing({ id: 31, variantId: 7, sku: 'CAP-M' });

      await service.execute(6, 7, 31, { sku: 'NOVO' });

      expect(skuLookups()).toEqual([
        { variantId: 7, sku: 'NOVO', id: { not: 31 } },
      ]);
    });
  });
});
