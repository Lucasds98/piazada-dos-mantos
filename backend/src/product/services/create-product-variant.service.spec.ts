import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  ProductAvailability,
  ProductVariantModel,
  SleeveType,
} from '@prisma/client';

import { CreateProductVariantDto } from '../dto/create-product-variant.dto';
import { ProductVariantRulesValidator } from '../validators/product-variant-rules.validator';
import { CreateProductVariantService } from './create-product-variant.service';
import {
  PrismaMock,
  asPrismaService,
  createPrismaMock,
} from './product-variant.test-utils';

interface VariantWhere {
  sku?: string;
  modelo?: ProductVariantModel;
  manga?: SleeveType;
}

describe('CreateProductVariantService', () => {
  let prisma: PrismaMock;
  let service: CreateProductVariantService;

  const validData: CreateProductVariantDto = {
    nome: 'Torcedor',
    sku: '  CAP-2324-01-TOR  ',
    modelo: ProductVariantModel.TORCEDOR,
    preco: 299.9,
  };

  /** Configura as buscas de SKU e de modelo + manga do validator. */
  function mockLookups({ skuTaken = false, duplicate = false } = {}) {
    prisma.productVariant.findFirst.mockImplementation(
      ({ where }: { where: VariantWhere }) => {
        if (where.sku) return Promise.resolve(skuTaken ? { id: 99 } : null);
        if (where.modelo && where.manga) {
          return Promise.resolve(
            duplicate ? { id: 98, nome: 'Torcedor existente' } : null,
          );
        }
        return Promise.resolve(null);
      },
    );
  }

  /** Dados enviados ao prisma.productVariant.create na última chamada. */
  function createdData() {
    const calls = prisma.productVariant.create.mock.calls as [
      { data: Record<string, unknown> },
    ][];

    return calls[calls.length - 1][0].data;
  }

  beforeEach(() => {
    prisma = createPrismaMock();
    const rules = new ProductVariantRulesValidator(asPrismaService(prisma));
    service = new CreateProductVariantService(asPrismaService(prisma), rules);

    prisma.product.findFirst.mockResolvedValue({ id: 6 });
    prisma.productVariant.findMany.mockResolvedValue([]);
    prisma.productVariant.create.mockImplementation(
      ({ data }: { data: object }) => Promise.resolve({ id: 1, ...data }),
    );
    mockLookups();
  });

  it('cria uma variante válida com SKU normalizado e padrões aplicados', async () => {
    await service.execute(6, validData);

    expect(createdData()).toMatchObject({
      productId: 6,
      sku: 'CAP-2324-01-TOR',
      manga: SleeveType.SHORT,
      ativo: true,
      disponibilidade: ProductAvailability.PRONTA_ENTREGA,
      prazoDias: null,
      ordem: 0,
    });
  });

  it('rejeita SKU duplicado', async () => {
    mockLookups({ skuTaken: true });

    await expect(service.execute(6, validData)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.productVariant.create).not.toHaveBeenCalled();
  });

  it('exige SKU (vazio ou somente espaços)', async () => {
    await expect(
      service.execute(6, { ...validData, sku: '   ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.productVariant.create).not.toHaveBeenCalled();
  });

  it('exige preço para variante ativa', async () => {
    await expect(
      service.execute(6, { ...validData, preco: undefined }),
    ).rejects.toThrow('Informe um preço maior que zero para variantes ativas.');
  });

  it('rejeita preço zero em variante ativa', async () => {
    await expect(
      service.execute(6, { ...validData, preco: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('permite variante inativa sem preço', async () => {
    await service.execute(6, { ...validData, preco: undefined, ativo: false });

    expect(createdData()).toMatchObject({ ativo: false });
  });

  it('rejeita duplicidade de modelo + manga entre variantes ativas', async () => {
    mockLookups({ duplicate: true });

    await expect(service.execute(6, validData)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.productVariant.create).not.toHaveBeenCalled();
  });

  it('não cria RETRO quando o produto já possui outras variantes', async () => {
    prisma.productVariant.findMany.mockResolvedValue([
      { id: 1, modelo: ProductVariantModel.TORCEDOR },
    ]);

    await expect(
      service.execute(6, { ...validData, modelo: ProductVariantModel.RETRO }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('não cria outro modelo quando o produto já possui RETRO', async () => {
    prisma.productVariant.findMany.mockResolvedValue([
      { id: 1, modelo: ProductVariantModel.RETRO },
    ]);

    await expect(service.execute(6, validData)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  // disponibilidade é legado: o prazo da encomenda é da versão e vale
  // para os tamanhos que aceitam encomenda
  it('não exige prazo pela disponibilidade (legado)', async () => {
    await service.execute(6, {
      ...validData,
      disponibilidade: ProductAvailability.SOB_ENCOMENDA,
    });

    expect(createdData()).toMatchObject({ prazoDias: null });
  });

  it('grava o prazo da encomenda mesmo com disponibilidade PRONTA_ENTREGA', async () => {
    await service.execute(6, {
      ...validData,
      disponibilidade: ProductAvailability.PRONTA_ENTREGA,
      prazoDias: 15,
    });

    expect(createdData()).toMatchObject({ prazoDias: 15 });
  });

  it('mantém o prazo em SOB_ENCOMENDA', async () => {
    await service.execute(6, {
      ...validData,
      disponibilidade: ProductAvailability.SOB_ENCOMENDA,
      prazoDias: 20,
    });

    expect(createdData()).toMatchObject({ prazoDias: 20 });
  });
});
