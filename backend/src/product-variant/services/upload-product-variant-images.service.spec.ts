import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { UploadedImageFile } from '../../storage/image-upload.rules';
import { ImageUploadService } from '../../storage/image-upload.service';
import {
  UploadProductVariantImagesService,
  VARIANT_IMAGES_MAX,
} from './upload-product-variant-images.service';

const R2 = 'https://img.exemplo.com/variantes/7/imagens';
const NOVAS = [`${R2}/nova-1.jpg`, `${R2}/nova-2.png`];
const ANTIGAS = [
  `${R2}/antiga-1.jpg`,
  '/images/br/a/time/pasta/variants/7/00.jpg',
];

const arquivo = { originalname: 'x.jpg' } as UploadedImageFile;

describe('UploadProductVariantImagesService', () => {
  let ordem: string[];
  let tx: {
    variantImage: {
      findMany: jest.Mock;
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    };
  };
  let prisma: {
    productVariant: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  let imageUpload: {
    uploadAll: jest.Mock;
    discard: jest.Mock;
    deleteUnreferenced: jest.Mock;
  };
  let service: UploadProductVariantImagesService;

  beforeEach(() => {
    ordem = [];
    tx = {
      variantImage: {
        findMany: jest.fn().mockResolvedValue(ANTIGAS.map((url) => ({ url }))),
        deleteMany: jest.fn(() => {
          ordem.push('deleteMany');
          return Promise.resolve({ count: 2 });
        }),
        createMany: jest.fn(() => {
          ordem.push('createMany');
          return Promise.resolve({ count: 2 });
        }),
      },
    };
    prisma = {
      productVariant: { findFirst: jest.fn().mockResolvedValue({ id: 7 }) },
      $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => {
        ordem.push('transaction:início');
        const resultado = await fn(tx);
        ordem.push('commit');
        return resultado;
      }),
    };
    imageUpload = {
      uploadAll: jest.fn(() => {
        ordem.push('upload');
        return Promise.resolve(NOVAS);
      }),
      discard: jest.fn().mockResolvedValue(undefined),
      deleteUnreferenced: jest.fn(() => {
        ordem.push('limpeza');
        return Promise.resolve({ removidas: 1, mantidas: 0, falhas: 0 });
      }),
    };
    service = new UploadProductVariantImagesService(
      prisma as unknown as PrismaService,
      imageUpload as unknown as ImageUploadService,
    );
  });

  it('envia ao R2, troca os registros numa transação e só depois limpa as antigas', async () => {
    const resultado = await service.execute(6, 7, [arquivo, arquivo]);

    expect(ordem).toEqual([
      'upload',
      'transaction:início',
      'deleteMany',
      'createMany',
      'commit',
      'limpeza',
    ]);
    expect(imageUpload.uploadAll).toHaveBeenCalledWith([arquivo, arquivo], {
      prefix: 'variantes/7/imagens',
      maxCount: VARIANT_IMAGES_MAX,
      vazio: 'Nenhuma imagem foi enviada.',
    });
    expect(tx.variantImage.createMany).toHaveBeenCalledWith({
      data: [
        { variantId: 7, url: NOVAS[0], ordem: 0, principal: true },
        { variantId: 7, url: NOVAS[1], ordem: 1, principal: false },
      ],
    });
    // As antigas vão para a limpeza, que mantém as referenciadas por pedidos
    expect(imageUpload.deleteUnreferenced).toHaveBeenCalledWith(ANTIGAS);
    expect(imageUpload.discard).not.toHaveBeenCalled();
    expect(resultado).toEqual({
      success: true,
      variantId: 7,
      total: 2,
      files: NOVAS,
    });
  });

  it('mantém o limite atual de 5 imagens por envio', () => {
    expect(VARIANT_IMAGES_MAX).toBe(5);
  });

  it('variante inexistente: 404 sem enviar nada', async () => {
    prisma.productVariant.findFirst.mockResolvedValue(null);

    await expect(service.execute(6, 99, [arquivo])).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(imageUpload.uploadAll).not.toHaveBeenCalled();
  });

  it.each([
    ['validação (400)', new BadRequestException('inválida')],
    ['R2 indisponível (503)', new ServiceUnavailableException('falha')],
  ])(
    'falha no envio por %s: banco e imagens antigas intactos',
    async (_caso, erro) => {
      imageUpload.uploadAll.mockRejectedValue(erro);

      await expect(service.execute(6, 7, [arquivo])).rejects.toBe(erro);

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
    },
  );

  it('falha na transação: remove as novas do R2 e preserva as antigas', async () => {
    tx.variantImage.createMany.mockRejectedValue(new Error('falha no banco'));

    await expect(service.execute(6, 7, [arquivo])).rejects.toThrow(
      'falha no banco',
    );

    expect(imageUpload.discard).toHaveBeenCalledWith(NOVAS);
    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });

  it('URL repetida entre antigas e novas nunca é apagada', async () => {
    tx.variantImage.findMany.mockResolvedValue([
      { url: NOVAS[0] },
      { url: ANTIGAS[0] },
    ]);

    await service.execute(6, 7, [arquivo]);

    expect(imageUpload.deleteUnreferenced).toHaveBeenCalledWith([ANTIGAS[0]]);
  });

  it('falha na limpeza das antigas não desfaz a troca', async () => {
    imageUpload.deleteUnreferenced.mockResolvedValue({
      removidas: 0,
      mantidas: 0,
      falhas: 1,
    });

    await expect(service.execute(6, 7, [arquivo])).resolves.toMatchObject({
      success: true,
    });
    expect(imageUpload.discard).not.toHaveBeenCalled();
  });
});
