import { StockMovementType } from '@prisma/client';

import {
  PrismaMock,
  asPrismaService,
  createPrismaMock,
} from '../../product/services/product-variant.test-utils';
import { StockMovementService } from '../../stock/services/stock-movement.service';
import { CreateProductVariantSizeService } from './create-product-variant-size.service';
import { UpdateProductVariantSizeService } from './update-product-variant-size.service';

const ADMIN = { email: 'admin@teste.local' };

/**
 * A quantidade do tamanho não é mais gravada direto: vai pelo serviço único
 * de estoque (StockMovementService.apply), na mesma transação.
 */
describe('Estoque dos tamanhos da variante (serviço único de estoque)', () => {
  let prisma: PrismaMock;
  let apply: jest.Mock;
  let stockService: StockMovementService;

  beforeEach(() => {
    prisma = createPrismaMock();
    prisma.productVariantSize.findUnique.mockResolvedValue({ id: 30 });
    apply = jest.fn().mockResolvedValue({ stock: {}, movement: null });
    stockService = { apply } as unknown as StockMovementService;
  });

  describe('UpdateProductVariantSizeService', () => {
    let service: UpdateProductVariantSizeService;

    beforeEach(() => {
      service = new UpdateProductVariantSizeService(
        asPrismaService(prisma),
        stockService,
      );
      prisma.productVariantSize.findFirst.mockResolvedValue({
        id: 30,
        sku: 'SKU-M',
        estoque: { id: 5, quantidade: 3, reservado: 0 },
      });
    });

    it('novo total vira ADJUSTMENT pelo serviço único, com o admin, na transação', async () => {
      await service.execute(6, 7, 30, { quantidade: 8 }, ADMIN);

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(apply).toHaveBeenCalledWith(prisma, {
        variantSizeId: 30,
        tipo: StockMovementType.ADJUSTMENT,
        quantidade: 8,
        observacao: 'Ajuste manual de estoque.',
        registradoPor: 'admin@teste.local',
      });
      // Nada de gravação direta (sem sobrescrever venda concorrente)
      expect(prisma.stock.update).not.toHaveBeenCalled();
      expect(prisma.stockMovement.create).not.toHaveBeenCalled();
    });

    it('zerar o estoque NÃO remove o tamanho da variante (só ajusta o Stock)', async () => {
      const deleteSize = jest.fn();
      Object.assign(prisma.productVariantSize, { delete: deleteSize });

      const result = await service.execute(6, 7, 30, { quantidade: 0 }, ADMIN);

      expect(apply).toHaveBeenCalledWith(prisma, {
        variantSizeId: 30,
        tipo: StockMovementType.ADJUSTMENT,
        quantidade: 0,
        observacao: 'Ajuste manual de estoque.',
        registradoPor: 'admin@teste.local',
      });
      expect(deleteSize).not.toHaveBeenCalled();
      // O tamanho continua existindo e é devolvido
      expect(result).toEqual({ id: 30 });
    });

    it('não mexe no estoque quando só o SKU é alterado', async () => {
      await service.execute(6, 7, 30, { sku: 'SKU-M' }, ADMIN);

      expect(apply).not.toHaveBeenCalled();
    });

    it('erro do serviço de estoque (ex.: 409) interrompe a edição', async () => {
      apply.mockRejectedValueOnce(new Error('não controla estoque'));

      await expect(
        service.execute(6, 7, 30, { quantidade: 2 }, ADMIN),
      ).rejects.toThrow('não controla estoque');
    });
  });

  describe('CreateProductVariantSizeService', () => {
    let service: CreateProductVariantSizeService;

    beforeEach(() => {
      service = new CreateProductVariantSizeService(
        asPrismaService(prisma),
        stockService,
      );

      prisma.productVariant.findFirst.mockResolvedValue({
        id: 7,
        product: { tipo: null },
      });
      prisma.size.findUnique.mockResolvedValue({
        id: 2,
        grade: 'ADULTO',
        ativo: true,
      });
      prisma.productVariantSize.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({ id: 30 });
      prisma.productVariantSize.create.mockResolvedValue({ id: 30 });
      prisma.stock.create.mockResolvedValue({ id: 5 });
    });

    it('cria o estoque zerado e registra o inicial como ADJUSTMENT pelo serviço único', async () => {
      await service.execute(6, 7, { sizeId: 2, quantidade: 4 }, ADMIN);

      expect(prisma.stock.create).toHaveBeenCalledWith({
        data: { variantSizeId: 30, quantidade: 0, reservado: 0 },
      });
      expect(apply).toHaveBeenCalledWith(prisma, {
        variantSizeId: 30,
        tipo: StockMovementType.ADJUSTMENT,
        quantidade: 4,
        observacao: 'Estoque inicial.',
        registradoPor: 'admin@teste.local',
      });
    });

    it('estoque inicial zero: sem movimentação', async () => {
      await service.execute(6, 7, { sizeId: 2 }, ADMIN);

      expect(prisma.stock.create).toHaveBeenCalled();
      expect(apply).not.toHaveBeenCalled();
    });

    it('tamanho nasce sem aceitar encomenda (padrão)', async () => {
      await service.execute(6, 7, { sizeId: 2 }, ADMIN);

      expect(prisma.productVariantSize.create).toHaveBeenCalledWith({
        data: {
          variantId: 7,
          sizeId: 2,
          sku: undefined,
          aceitaEncomenda: false,
        },
      });
    });

    it('aceitaEncomenda com prazo na versão: grava; estoque físico continua permitido', async () => {
      prisma.productVariant.findFirst.mockResolvedValue({
        id: 7,
        prazoDias: 30,
        product: { tipo: null },
      });

      await service.execute(
        6,
        7,
        { sizeId: 2, aceitaEncomenda: true, quantidade: 3 },
        ADMIN,
      );

      expect(prisma.productVariantSize.create).toHaveBeenCalledWith({
        data: {
          variantId: 7,
          sizeId: 2,
          sku: undefined,
          aceitaEncomenda: true,
        },
      });
      expect(apply).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({ quantidade: 3 }),
      );
    });

    it('aceitaEncomenda sem prazo na versão → 400 e nada é criado', async () => {
      prisma.productVariant.findFirst.mockResolvedValue({
        id: 7,
        prazoDias: null,
      });

      await expect(
        service.execute(6, 7, { sizeId: 2, aceitaEncomenda: true }, ADMIN),
      ).rejects.toThrow(
        'Informe o prazo da encomenda (dias) na versão antes de aceitar encomenda neste tamanho.',
      );
      expect(prisma.productVariantSize.create).not.toHaveBeenCalled();
    });
  });

  describe('UpdateProductVariantSizeService — aceita encomenda', () => {
    let service: UpdateProductVariantSizeService;

    beforeEach(() => {
      service = new UpdateProductVariantSizeService(
        asPrismaService(prisma),
        stockService,
      );
    });

    const withPrazo = (prazoDias: number | null) =>
      prisma.productVariantSize.findFirst.mockResolvedValue({
        id: 30,
        sku: 'SKU-M',
        estoque: { id: 5, quantidade: 0, reservado: 0 },
        variant: { prazoDias },
      });

    it('liga aceitaEncomenda sem mexer no estoque', async () => {
      withPrazo(30);

      await service.execute(6, 7, 30, { aceitaEncomenda: true }, ADMIN);

      expect(prisma.productVariantSize.update).toHaveBeenCalledWith({
        where: { id: 30 },
        data: { aceitaEncomenda: true },
      });
      expect(apply).not.toHaveBeenCalled();
    });

    it('desliga aceitaEncomenda mesmo sem prazo', async () => {
      withPrazo(null);

      await service.execute(6, 7, 30, { aceitaEncomenda: false }, ADMIN);

      expect(prisma.productVariantSize.update).toHaveBeenCalledWith({
        where: { id: 30 },
        data: { aceitaEncomenda: false },
      });
    });

    it('ligar aceitaEncomenda sem prazo na versão → 400', async () => {
      withPrazo(null);

      await expect(
        service.execute(6, 7, 30, { aceitaEncomenda: true }, ADMIN),
      ).rejects.toThrow(
        'Informe o prazo da encomenda (dias) na versão antes de aceitar encomenda neste tamanho.',
      );
      expect(prisma.productVariantSize.update).not.toHaveBeenCalled();
    });
  });
});
