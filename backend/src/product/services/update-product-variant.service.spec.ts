import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  Prisma,
  ProductAvailability,
  ProductVariantModel,
  SleeveType,
} from '@prisma/client';

import { ProductVariantRulesValidator } from '../validators/product-variant-rules.validator';
import {
  PrismaMock,
  asPrismaService,
  createPrismaMock,
} from './product-variant.test-utils';
import { UpdateProductVariantService } from './update-product-variant.service';

interface VariantWhere {
  id?: number | { not: number };
  productId?: number;
  sku?: string;
  modelo?: ProductVariantModel;
  manga?: SleeveType;
  ativo?: boolean;
}

const VARIANT_ID = 7;

describe('UpdateProductVariantService', () => {
  let prisma: PrismaMock;
  let service: UpdateProductVariantService;

  const existingVariant = {
    id: VARIANT_ID,
    productId: 6,
    nome: 'Torcedor',
    sku: 'CAP-2324-01-TOR',
    modelo: ProductVariantModel.TORCEDOR,
    manga: SleeveType.SHORT,
    preco: new Prisma.Decimal(299.9),
    disponibilidade: ProductAvailability.PRONTA_ENTREGA,
    prazoDias: null,
    ativo: true,
  };

  /**
   * Simula as buscas feitas pelo service e pelo validator.
   * A busca de duplicidade só encontra conflito se NÃO excluir a própria
   * variante (id: { not: VARIANT_ID }).
   */
  function mockLookups({
    variant = existingVariant,
    skuTaken = false,
    duplicateOther = false,
  }: {
    variant?: object;
    skuTaken?: boolean;
    duplicateOther?: boolean;
  } = {}) {
    prisma.productVariant.findFirst.mockImplementation(
      ({ where }: { where: VariantWhere }) => {
        if (where.id === VARIANT_ID) return Promise.resolve(variant);
        if (where.modelo === ProductVariantModel.RETRO && !where.manga) {
          return Promise.resolve(null);
        }
        if (where.sku) return Promise.resolve(skuTaken ? { id: 99 } : null);
        if (where.modelo && where.manga) {
          const excludesSelf =
            typeof where.id === 'object' && where.id.not === VARIANT_ID;

          if (!excludesSelf) return Promise.resolve({ id: VARIANT_ID });
          return Promise.resolve(
            duplicateOther ? { id: 8, nome: 'Outra Torcedor' } : null,
          );
        }
        return Promise.resolve(null);
      },
    );
  }

  beforeEach(() => {
    prisma = createPrismaMock();
    const rules = new ProductVariantRulesValidator(asPrismaService(prisma));
    service = new UpdateProductVariantService(asPrismaService(prisma), rules);

    prisma.product.findFirst.mockResolvedValue({ id: 6 });
    prisma.productVariant.count.mockResolvedValue(0);
    prisma.productVariant.update.mockImplementation(
      ({ data }: { data: object }) =>
        Promise.resolve({ ...existingVariant, ...data }),
    );
    mockLookups();
  });

  it('edita sem ser bloqueada pela própria variante (modelo + manga)', async () => {
    await service.execute(6, VARIANT_ID, { nome: 'Torcedor 23/24' });

    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: VARIANT_ID },
      data: { nome: 'Torcedor 23/24' },
    });
  });

  it('rejeita alteração que gera duplicidade com outra variante ativa', async () => {
    mockLookups({ duplicateOther: true });

    await expect(
      service.execute(6, VARIANT_ID, { manga: SleeveType.SHORT }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.productVariant.update).not.toHaveBeenCalled();
  });

  it('desativa a variante sem exigir preço, SKU ou unicidade', async () => {
    mockLookups({
      variant: { ...existingVariant, preco: null, sku: null },
      duplicateOther: true,
    });

    await service.execute(6, VARIANT_ID, { ativo: false });

    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: VARIANT_ID },
      data: { ativo: false },
    });
  });

  it('rejeita SKU duplicado de outra variante', async () => {
    mockLookups({ skuTaken: true });

    await expect(
      service.execute(6, VARIANT_ID, { sku: 'CAP-OUTRA' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejeita SKU vazio na edição', async () => {
    await expect(
      service.execute(6, VARIANT_ID, { sku: '  ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('normaliza o SKU ao editar', async () => {
    await service.execute(6, VARIANT_ID, { sku: '  CAP-NOVO ' });

    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: VARIANT_ID },
      data: { sku: 'CAP-NOVO' },
    });
  });

  it('rejeita preço inválido em variante ativa', async () => {
    await expect(
      service.execute(6, VARIANT_ID, { preco: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reativar variante sem preço é rejeitado', async () => {
    mockLookups({
      variant: { ...existingVariant, ativo: false, preco: null },
    });

    await expect(
      service.execute(6, VARIANT_ID, { ativo: true }),
    ).rejects.toThrow('Informe um preço maior que zero para variantes ativas.');
  });

  it('não permite trocar para RETRO quando há outras variantes', async () => {
    prisma.productVariant.count.mockResolvedValue(1);

    await expect(
      service.execute(6, VARIANT_ID, { modelo: ProductVariantModel.RETRO }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  // disponibilidade é legado: não decide mais o prazo nem o modo de venda
  it('disponibilidade (legado) não exige nem apaga o prazo da encomenda', async () => {
    mockLookups({
      variant: {
        ...existingVariant,
        disponibilidade: ProductAvailability.SOB_ENCOMENDA,
        prazoDias: 20,
      },
    });

    await service.execute(6, VARIANT_ID, {
      disponibilidade: ProductAvailability.PRONTA_ENTREGA,
    });

    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: VARIANT_ID },
      data: { disponibilidade: ProductAvailability.PRONTA_ENTREGA },
    });
  });

  it('define o prazo da encomenda em qualquer versão', async () => {
    await service.execute(6, VARIANT_ID, { prazoDias: 30 });

    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: VARIANT_ID },
      data: { prazoDias: 30 },
    });
  });

  it('não remove o prazo enquanto houver tamanho que aceita encomenda', async () => {
    mockLookups({ variant: { ...existingVariant, prazoDias: 30 } });
    prisma.productVariantSize.count.mockResolvedValue(2);

    await expect(
      service.execute(6, VARIANT_ID, { prazoDias: null }),
    ).rejects.toThrow(
      'Informe o prazo da encomenda: há tamanhos desta versão que aceitam encomenda.',
    );
    expect(prisma.productVariantSize.count).toHaveBeenCalledWith({
      where: { variantId: VARIANT_ID, aceitaEncomenda: true },
    });
    expect(prisma.productVariant.update).not.toHaveBeenCalled();
  });

  it('remove o prazo quando nenhum tamanho aceita encomenda', async () => {
    mockLookups({ variant: { ...existingVariant, prazoDias: 30 } });
    prisma.productVariantSize.count.mockResolvedValue(0);

    await service.execute(6, VARIANT_ID, { prazoDias: null });

    expect(prisma.productVariant.update).toHaveBeenCalledWith({
      where: { id: VARIANT_ID },
      data: { prazoDias: null },
    });
  });
});
