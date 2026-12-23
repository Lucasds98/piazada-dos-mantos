import { NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';
import { DeleteProductVariantPhotoService } from './delete-product-variant-photo.service';

const URL_LEGADA = '/images/br/serie-a/time/pasta/variants/7/photos/00.jpg';

describe('DeleteProductVariantPhotoService', () => {
  let ordem: string[];
  let tx: {
    productVariantPhoto: {
      delete: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
  };
  let prisma: {
    productVariantPhoto: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  let imageUpload: { deleteUnreferenced: jest.Mock };
  let service: DeleteProductVariantPhotoService;

  beforeEach(() => {
    ordem = [];
    tx = {
      productVariantPhoto: {
        delete: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([
          { id: 4, ordem: 2 },
          { id: 5, ordem: 1 },
        ]),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma = {
      productVariantPhoto: {
        findFirst: jest.fn().mockResolvedValue({ id: 3, url: URL_LEGADA }),
      },
      $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => {
        const resultado = await fn(tx);
        ordem.push('commit');
        return resultado;
      }),
    };
    imageUpload = {
      deleteUnreferenced: jest.fn(() => {
        ordem.push('limpeza');
        return Promise.resolve({ removidas: 0, mantidas: 0, falhas: 0 });
      }),
    };
    service = new DeleteProductVariantPhotoService(
      prisma as unknown as PrismaService,
      imageUpload as unknown as ImageUploadService,
    );
  });

  it('apaga o registro, refaz a ordem e limpa depois do commit', async () => {
    const resultado = await service.execute(6, 7, 3);

    expect(tx.productVariantPhoto.delete).toHaveBeenCalledWith({
      where: { id: 3 },
    });
    expect(tx.productVariantPhoto.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { ordem: 0 },
    });
    expect(ordem).toEqual(['commit', 'limpeza']);
    // Caminho antigo: o serviço de imagens ignora (nada é apagado do disco)
    expect(imageUpload.deleteUnreferenced).toHaveBeenCalledWith([URL_LEGADA]);
    expect(resultado.success).toBe(true);
  });

  it('foto inexistente: 404', async () => {
    prisma.productVariantPhoto.findFirst.mockResolvedValue(null);

    await expect(service.execute(6, 7, 99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });

  it('falha no banco: o objeto é preservado', async () => {
    tx.productVariantPhoto.delete.mockRejectedValue(new Error('falha'));

    await expect(service.execute(6, 7, 3)).rejects.toThrow('falha');
    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });
});
