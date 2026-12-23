import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { ImageUploadService } from '../../storage/image-upload.service';
import { DeleteProductVariantService } from './delete-product-variant.service';
import {
  PrismaMock,
  asPrismaService,
  createPrismaMock,
} from './product-variant.test-utils';

describe('DeleteProductVariantService', () => {
  let prisma: PrismaMock;
  let service: DeleteProductVariantService;
  let imageUpload: { deleteUnreferenced: jest.Mock };

  const R2_URL =
    'https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg';
  const LEGADA =
    '/images/pais-teste/liga-teste/time-teste/23-24-01/variants/7/00.jpg';

  // Estrutura temporária: {tmp}/backend (cwd) e {tmp}/public/images/...
  let tmpRoot: string;
  let productDir: string;
  let variantDir: string;
  let otherVariantDir: string;

  const variantWithProduct = {
    id: 7,
    productId: 6,
    images: [{ url: R2_URL }, { url: LEGADA }],
    product: {
      folder: '23-24-01',
      team: {
        slug: 'time-teste',
        league: { slug: 'liga-teste', country: { slug: 'pais-teste' } },
      },
    },
  };

  function mockDependencies({
    patches = 0,
    photos = 0,
    cartItems = 0,
    orderItems = 0,
    reserved = 0,
  } = {}) {
    prisma.productPatch.count.mockResolvedValue(patches);
    prisma.productVariantPhoto.count.mockResolvedValue(photos);
    prisma.cartItem.count.mockResolvedValue(cartItems);
    prisma.orderItem.count.mockResolvedValue(orderItems);
    prisma.stock.count.mockResolvedValue(reserved);
  }

  function writeFile(dir: string, name: string) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), 'x');
  }

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'variant-delete-'));
    fs.mkdirSync(path.join(tmpRoot, 'backend'));
    jest.spyOn(process, 'cwd').mockReturnValue(path.join(tmpRoot, 'backend'));

    productDir = path.join(
      tmpRoot,
      'public',
      'images',
      'pais-teste',
      'liga-teste',
      'time-teste',
      '23-24-01',
    );
    variantDir = path.join(productDir, 'variants', '7');
    otherVariantDir = path.join(productDir, 'variants', '8');

    writeFile(productDir, '00.jpg');
    writeFile(path.join(productDir, 'thumbs'), '00.webp');
    writeFile(variantDir, '00.jpg');
    writeFile(variantDir, '01.jpg');
    writeFile(otherVariantDir, '00.jpg');

    prisma = createPrismaMock();
    imageUpload = {
      deleteUnreferenced: jest
        .fn()
        .mockResolvedValue({ removidas: 1, mantidas: 0, falhas: 0 }),
    };
    service = new DeleteProductVariantService(
      asPrismaService(prisma),
      imageUpload as unknown as ImageUploadService,
    );

    prisma.productVariant.findFirst.mockResolvedValue(variantWithProduct);
    prisma.productVariant.delete.mockResolvedValue({ id: 7 });
    mockDependencies();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('exclui a variante sem dependentes', async () => {
    const result = await service.execute(6, 7);

    expect(prisma.productVariant.delete).toHaveBeenCalledWith({
      where: { id: 7 },
    });
    expect(result.success).toBe(true);
  });

  it('exclusão física remove a pasta de arquivos da variante', async () => {
    const result = await service.execute(6, 7);

    expect(fs.existsSync(variantDir)).toBe(false);
    expect(result.filesRemoved).toBe(true);
  });

  it('não remove arquivos do produto nem de outras variantes', async () => {
    await service.execute(6, 7);

    expect(fs.existsSync(path.join(productDir, '00.jpg'))).toBe(true);
    expect(fs.existsSync(path.join(productDir, 'thumbs', '00.webp'))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(otherVariantDir, '00.jpg'))).toBe(true);
  });

  it('não remove arquivos quando a exclusão no banco falha', async () => {
    prisma.productVariant.delete.mockRejectedValue(new Error('falha no banco'));

    await expect(service.execute(6, 7)).rejects.toThrow('falha no banco');

    expect(fs.existsSync(path.join(variantDir, '00.jpg'))).toBe(true);
    expect(fs.existsSync(path.join(variantDir, '01.jpg'))).toBe(true);
  });

  it('não remove arquivos quando há dependentes (409)', async () => {
    mockDependencies({ patches: 1 });

    await expect(service.execute(6, 7)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(prisma.productVariant.delete).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(variantDir, '00.jpg'))).toBe(true);
  });

  it('erro de filesystem não desfaz a exclusão já confirmada no banco', async () => {
    jest
      .spyOn(fs.promises, 'rm')
      .mockRejectedValue(new Error('arquivo em uso'));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const result = await service.execute(6, 7);

    expect(prisma.productVariant.delete).toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.filesRemoved).toBe(false);
  });

  it('depois da exclusão, pede a remoção das imagens da variante no R2', async () => {
    await service.execute(6, 7);

    // O serviço de imagens só remove URLs do bucket que nada mais referencia
    expect(imageUpload.deleteUnreferenced).toHaveBeenCalledWith([
      R2_URL,
      LEGADA,
    ]);
    expect(
      prisma.productVariant.delete.mock.invocationCallOrder[0],
    ).toBeLessThan(imageUpload.deleteUnreferenced.mock.invocationCallOrder[0]);
  });

  it('não remove imagens do R2 quando a exclusão no banco falha', async () => {
    prisma.productVariant.delete.mockRejectedValue(new Error('falha no banco'));

    await expect(service.execute(6, 7)).rejects.toThrow('falha no banco');

    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });

  it('não remove imagens do R2 quando há dependentes (409)', async () => {
    mockDependencies({ orderItems: 1 });

    await expect(service.execute(6, 7)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });

  it('funciona quando a variante não tem pasta de arquivos', async () => {
    fs.rmSync(variantDir, { recursive: true });

    const result = await service.execute(6, 7);

    expect(result.success).toBe(true);
    expect(fs.existsSync(path.join(productDir, '00.jpg'))).toBe(true);
  });

  it.each([
    ['patch', { patches: 1 }],
    ['foto', { photos: 2 }],
    ['item de carrinho', { cartItems: 1 }],
    ['item de pedido', { orderItems: 3 }],
    ['estoque reservado', { reserved: 1 }],
  ])('bloqueia com 409 quando há %s', async (_label, deps) => {
    mockDependencies(deps);

    await expect(service.execute(6, 7)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.productVariant.delete).not.toHaveBeenCalled();
  });

  it('a mensagem sugere desativar a variante', async () => {
    mockDependencies({ patches: 1 });

    await expect(service.execute(6, 7)).rejects.toThrow(
      'Desative a variante em vez de excluí-la.',
    );
  });

  it('retorna 404 para variante inexistente', async () => {
    prisma.productVariant.findFirst.mockResolvedValue(null);

    await expect(service.execute(6, 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
