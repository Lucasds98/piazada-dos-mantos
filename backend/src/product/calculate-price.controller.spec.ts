import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { PrismaService } from '../prisma/prisma.service';
import { PriceCalculationService } from '../settings/price-calculation.service';
import { StoreSettingsService } from '../settings/store-settings.service';
import { ProductVariantController } from './product-variant.controller';

// Mesmos valores das configurações atuais da loja
const PERSONALIZACAO = 35;
const TAMANHO_ESPECIAL = 29.99;

// Produto 1 com duas versões: 10 (R$ 199,90) com o tamanho M que NÃO aceita
// encomenda e 11 (R$ 229,90) com o M que aceita. A disponibilidade da versão
// é legado: a versão 10 também tem um G que aceita encomenda.
const VARIANTS = [
  { id: 10, productId: 1, preco: 199.9, disponibilidade: 'PRONTA_ENTREGA' },
  { id: 11, productId: 1, preco: 229.9, disponibilidade: 'SOB_ENCOMENDA' },
];
const NORMAL = { especial: false, adicional: null };
const VARIANT_SIZES = [
  { id: 100, variantId: 10, size: { id: 2, nome: 'M', ordem: 2, ...NORMAL } },
  { id: 110, variantId: 11, size: { id: 2, nome: 'M', ordem: 2, ...NORMAL } },
  { id: 101, variantId: 10, size: { id: 3, nome: 'G', ordem: 3, ...NORMAL } },
  // Adicional de tamanho: depende do tamanho, nunca da posição
  {
    id: 120,
    variantId: 10,
    size: { id: 4, nome: '14', ordem: 9, ...NORMAL },
  },
  {
    id: 121,
    variantId: 10,
    size: { id: 5, nome: '3XL', ordem: 1, especial: true, adicional: null },
  },
  {
    id: 122,
    variantId: 10,
    size: {
      id: 6,
      nome: '16',
      ordem: 2,
      especial: true,
      adicional: new Prisma.Decimal('7.50'),
    },
  },
  {
    id: 123,
    variantId: 10,
    size: {
      id: 7,
      nome: '18',
      ordem: 7,
      especial: true,
      adicional: new Prisma.Decimal(0),
    },
  },
].map((vs) => ({ ...vs, aceitaEncomenda: vs.id !== 100 }));

const prisma = {
  productVariant: {
    findFirst: ({ where }: { where: { id: number; productId: number } }) =>
      Promise.resolve(
        VARIANTS.find(
          (variant) =>
            variant.id === where.id && variant.productId === where.productId,
        ) ?? null,
      ),
  },
  productVariantSize: {
    findUnique: ({ where }: { where: { id: number } }) =>
      Promise.resolve(VARIANT_SIZES.find((vs) => vs.id === where.id) ?? null),
  },
  productPatch: {
    findFirst: () => Promise.resolve(null),
  },
};

describe('POST /products/:productId/variants/:variantId/calculate-price — personalização', () => {
  let app: INestApplication<App>;

  const calculate = (variantId: number, body: object) =>
    request(app.getHttpServer())
      .post(`/products/1/variants/${variantId}/calculate-price`)
      .send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProductVariantController],
      providers: [
        // Cálculo real (o mesmo do carrinho)
        PriceCalculationService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: StoreSettingsService,
          useValue: {
            getPersonalizationPrice: () => Promise.resolve(PERSONALIZACAO),
            getSpecialSizePrice: () => Promise.resolve(TAMANHO_ESPECIAL),
          },
        },
      ],
    })
      // Demais services do controller não participam deste teste
      .useMocker(() => ({}))
      .compile();

    app = moduleRef.createNestApplication();
    // Mesmo pipe global do main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['posição acima de 5 sem adicional', 120, 0],
    ['1ª posição com o adicional padrão', 121, TAMANHO_ESPECIAL],
    ['valor próprio', 122, 7.5],
    ['valor próprio zero (não cai no padrão)', 123, 0],
  ])(
    'adicional de tamanho: %s',
    async (_caso, productSizeId, adicionalTamanho) => {
      const response = await calculate(10, { productSizeId }).expect(201);

      expect(response.body).toMatchObject({
        precoBase: 199.9,
        adicionalTamanho,
        total: Number((199.9 + adicionalTamanho).toFixed(2)),
      });
    },
  );

  it('1. sob encomenda + personalização: inclui o adicional', async () => {
    const response = await calculate(11, {
      productSizeId: 110,
      personalizacao: true,
    }).expect(201);

    expect(response.body).toEqual({
      precoBase: 229.9,
      adicionalTamanho: 0,
      adicionalPatch: 0,
      adicionalPersonalizacao: PERSONALIZACAO,
      total: 264.9,
    });
  });

  it('2. sob encomenda sem personalização: sem o adicional', async () => {
    const response = await calculate(11, {
      productSizeId: 110,
      personalizacao: false,
    }).expect(201);

    expect(response.body).toMatchObject({
      adicionalPersonalizacao: 0,
      total: 229.9,
    });
  });

  it('3. pronta entrega sem personalização: calcula normalmente', async () => {
    const semCampo = await calculate(10, { productSizeId: 100 }).expect(201);
    const falso = await calculate(10, {
      productSizeId: 100,
      personalizacao: false,
    }).expect(201);

    for (const response of [semCampo, falso]) {
      expect(response.body).toEqual({
        precoBase: 199.9,
        adicionalTamanho: 0,
        adicionalPatch: 0,
        adicionalPersonalizacao: 0,
        total: 199.9,
      });
    }
  });

  it('disponibilidade da versão (legado) não decide: tamanho que aceita encomenda permite personalização', async () => {
    // Versão 10 está como PRONTA_ENTREGA, mas o G aceita encomenda
    const response = await calculate(10, {
      productSizeId: 101,
      personalizacao: true,
    }).expect(201);

    expect(response.body).toMatchObject({
      adicionalPersonalizacao: PERSONALIZACAO,
      total: 234.9,
    });
  });

  it('4. pronta entrega + personalização: 400 com a mesma mensagem do carrinho (sem preço)', async () => {
    const response = await calculate(10, {
      productSizeId: 100,
      personalizacao: true,
    }).expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      message: 'Personalização disponível somente para produtos sob encomenda.',
    });
    expect(response.body).not.toHaveProperty('total');
  });
});
