import {
  orderItemImage,
  resolveOrderItemSku,
  variantLabel,
} from './order-item.snapshot';
import { OrderCodeService } from './services/order-code.service';

const IDS = { productId: 6, variantId: 17, productSizeId: 15 };

describe('SKU do item do pedido (ordem: tamanho → oferta → produto → SNAP)', () => {
  it('usa o SKU do ProductVariantSize quando existe', () => {
    expect(
      resolveOrderItemSku({
        ...IDS,
        sizeSku: 'CAP-M',
        variantSku: 'CAP',
        productSku: 'PROD',
      }),
    ).toEqual({ sku: 'CAP-M', origem: 'TAMANHO' });
  });

  it('cai para o SKU da ProductVariant', () => {
    expect(
      resolveOrderItemSku({
        ...IDS,
        sizeSku: null,
        variantSku: 'CAP',
        productSku: 'PROD',
      }),
    ).toEqual({ sku: 'CAP', origem: 'OFERTA' });
  });

  it('cai para o SKU do Product', () => {
    expect(
      resolveOrderItemSku({
        ...IDS,
        sizeSku: '  ',
        variantSku: null,
        productSku: 'PROD',
      }),
    ).toEqual({ sku: 'PROD', origem: 'PRODUTO' });
  });

  it('gera SNAP-P{produto}-V{oferta}-S{tamanho} quando nenhum existe', () => {
    expect(resolveOrderItemSku({ ...IDS })).toEqual({
      sku: 'SNAP-P6-V17-S15',
      origem: 'SNAPSHOT',
    });
  });

  it('o SKU SNAP é determinístico', () => {
    expect(resolveOrderItemSku(IDS).sku).toBe(resolveOrderItemSku(IDS).sku);
  });
});

describe('rótulo, imagem e prazo do snapshot', () => {
  it.each([
    [{ modelo: 'TORCEDOR', manga: 'SHORT' }, 'Torcedor · Manga curta'],
    [{ modelo: 'JOGADOR', manga: 'LONG' }, 'Jogador · Manga comprida'],
    [
      { modelo: 'TORCEDOR_JOGADOR', manga: 'SHORT' },
      'Torcedor/Jogador · Manga curta',
    ],
    [{ modelo: 'RETRO', manga: 'LONG' }, 'Retrô'],
  ] as const)('%j → %s', (variant, label) => {
    expect(variantLabel(variant)).toBe(label);
  });

  const product = {
    folder: '23-24-01',
    images: [{ fileName: '00.jpg' }],
    team: {
      slug: 'athletico-paranaense',
      league: { slug: 'brasileirao-serie-a', country: { slug: 'brasil' } },
    },
  };

  it('imagem: foto principal da oferta tem prioridade', () => {
    expect(
      orderItemImage({
        variantImages: [
          { url: '/v/2.jpg', principal: false, ordem: 0 },
          { url: '/v/1.jpg', principal: true, ordem: 1 },
        ],
        product,
      }),
    ).toBe('/v/1.jpg');
  });

  it('imagem: sem foto da oferta, usa a imagem original do produto', () => {
    expect(orderItemImage({ variantImages: [], product })).toBe(
      '/images/brasil/brasileirao-serie-a/athletico-paranaense/23-24-01/00.jpg',
    );
  });

  it('imagem: URL absoluta do R2 é gravada no pedido sem alteração', () => {
    const r2 =
      'https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg';

    // Fica no histórico do pedido; a limpeza do R2 nunca remove essa URL
    expect(
      orderItemImage({
        variantImages: [{ url: r2, principal: true, ordem: 0 }],
        product,
      }),
    ).toBe(r2);
  });

  it('imagem: sem nenhuma imagem → null', () => {
    expect(
      orderItemImage({
        variantImages: [],
        product: { ...product, images: [] },
      }),
    ).toBeNull();
  });

  // Prazo do item: ver prazoDoModo (product-variant-size/sale-mode.spec)
});

describe('OrderCodeService', () => {
  const service = new OrderCodeService();

  it('formato PZM-AAAAMMDD-XXXX com a data de Brasília', () => {
    // 02/10/2026 01:30 UTC ainda é 01/10 em Brasília (UTC−3)
    expect(service.generate(new Date('2026-10-02T01:30:00Z'))).toMatch(
      /^PZM-20261001-[A-HJ-NP-Z2-9]{4}$/,
    );
  });

  it('códigos variam entre chamadas', () => {
    const codes = new Set(Array.from({ length: 50 }, () => service.generate()));

    expect(codes.size).toBeGreaterThan(45);
  });

  it('nextAvailable tenta de novo em colisão', async () => {
    const generate = jest
      .spyOn(service, 'generate')
      .mockReturnValueOnce('PZM-20261002-AAAA')
      .mockReturnValueOnce('PZM-20261002-BBBB');

    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({ id: 1 }) // AAAA já existe
      .mockResolvedValueOnce(null);

    const codigo = await service.nextAvailable({
      order: { findUnique },
    } as never);

    expect(codigo).toBe('PZM-20261002-BBBB');
    expect(findUnique).toHaveBeenCalledTimes(2);

    generate.mockRestore();
  });

  it('nextAvailable desiste após 5 colisões (409)', async () => {
    const findUnique = jest.fn().mockResolvedValue({ id: 1 });

    await expect(
      service.nextAvailable({ order: { findUnique } } as never),
    ).rejects.toThrow('Não foi possível gerar o código do pedido.');
    expect(findUnique).toHaveBeenCalledTimes(5);
  });
});
