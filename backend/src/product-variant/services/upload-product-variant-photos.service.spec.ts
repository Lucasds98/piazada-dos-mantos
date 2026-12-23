import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { UploadedImageFile } from '../../storage/image-upload.rules';
import { ImageUploadService } from '../../storage/image-upload.service';
import {
  UploadProductVariantPhotosService,
  VARIANT_PHOTOS_MAX,
} from './upload-product-variant-photos.service';

const R2 = 'https://img.exemplo.com/variantes/7/fotos';
const NOVAS = [`${R2}/nova-1.jpg`, `${R2}/nova-2.webp`];
const ANTIGAS = [`${R2}/antiga.jpg`];

const arquivo = { originalname: 'x.jpg' } as UploadedImageFile;

describe('UploadProductVariantPhotosService', () => {
  let ordem: string[];
  let tx: {
    productVariantPhoto: {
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
  let service: UploadProductVariantPhotosService;

  beforeEach(() => {
    ordem = [];
    tx = {
      productVariantPhoto: {
        findMany: jest.fn().mockResolvedValue(ANTIGAS.map((url) => ({ url }))),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    prisma = {
      productVariant: { findFirst: jest.fn().mockResolvedValue({ id: 7 }) },
      $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => {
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
    service = new UploadProductVariantPhotosService(
      prisma as unknown as PrismaService,
      imageUpload as unknown as ImageUploadService,
    );
  });

  it('envia, troca os registros em transação e limpa as antigas depois do commit', async () => {
    const resultado = await service.execute(6, 7, [arquivo, arquivo]);

    expect(ordem).toEqual(['upload', 'commit', 'limpeza']);
    expect(imageUpload.uploadAll).toHaveBeenCalledWith([arquivo, arquivo], {
      prefix: 'variantes/7/fotos',
      maxCount: 10,
      vazio: 'Nenhuma foto foi enviada.',
    });
    expect(tx.productVariantPhoto.deleteMany).toHaveBeenCalledWith({
      where: { variantId: 7 },
    });
    expect(tx.productVariantPhoto.createMany).toHaveBeenCalledWith({
      data: [
        { variantId: 7, url: NOVAS[0], ordem: 0 },
        { variantId: 7, url: NOVAS[1], ordem: 1 },
      ],
    });
    expect(imageUpload.deleteUnreferenced).toHaveBeenCalledWith(ANTIGAS);
    expect(resultado.files).toEqual(NOVAS);
  });

  it('mantém o limite atual de 10 fotos por envio', () => {
    expect(VARIANT_PHOTOS_MAX).toBe(10);
  });

  it('variante inexistente: 404 sem enviar nada', async () => {
    prisma.productVariant.findFirst.mockResolvedValue(null);

    await expect(service.execute(6, 99, [arquivo])).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(imageUpload.uploadAll).not.toHaveBeenCalled();
  });

  it('falha no R2: nenhum registro alterado', async () => {
    imageUpload.uploadAll.mockRejectedValue(
      new ServiceUnavailableException('falha'),
    );

    await expect(service.execute(6, 7, [arquivo])).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('falha na transação: remove as novas e preserva as antigas', async () => {
    tx.productVariantPhoto.deleteMany.mockRejectedValue(new Error('falha'));

    await expect(service.execute(6, 7, [arquivo])).rejects.toThrow('falha');

    expect(imageUpload.discard).toHaveBeenCalledWith(NOVAS);
    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });
});
