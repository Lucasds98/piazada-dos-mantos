import { NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ImageUploadService } from '../../storage/image-upload.service';
import { DeleteProductVariantImageService } from './delete-product-variant-image.service';

const URL_R2 =
  'https://img.exemplo.com/variantes/7/imagens/0b6a2f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg';

describe('DeleteProductVariantImageService', () => {
  let ordem: string[];
  let tx: {
    variantImage: { delete: jest.Mock; findMany: jest.Mock; update: jest.Mock };
  };
  let prisma: {
    variantImage: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  let imageUpload: { deleteUnreferenced: jest.Mock };
  let service: DeleteProductVariantImageService;

  beforeEach(() => {
    ordem = [];
    tx = {
      variantImage: {
        delete: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    prisma = {
      variantImage: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 1, url: URL_R2, principal: true, ordem: 0 }),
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
        return Promise.resolve({ removidas: 1, mantidas: 0, falhas: 0 });
      }),
    };
    service = new DeleteProductVariantImageService(
      prisma as unknown as PrismaService,
      imageUpload as unknown as ImageUploadService,
    );
  });

  it('apaga o registro e, depois do commit, pede a remoção do objeto', async () => {
    const resultado = await service.execute(6, 7, 1);

    expect(tx.variantImage.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    expect(ordem).toEqual(['commit', 'limpeza']);
    // A limpeza mantém o objeto se um pedido ou outro registro usar a URL
    expect(imageUpload.deleteUnreferenced).toHaveBeenCalledWith([URL_R2]);
    expect(resultado).toEqual({
      success: true,
      message: 'Imagem removida da variante com sucesso.',
    });
  });

  it('principal removida: a primeira restante assume e a ordem é refeita', async () => {
    tx.variantImage.findMany.mockResolvedValue([
      { id: 2, ordem: 1, principal: false },
      { id: 3, ordem: 2, principal: false },
    ]);

    await service.execute(6, 7, 1);

    expect(tx.variantImage.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { ordem: 0, principal: true },
    });
    expect(tx.variantImage.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { ordem: 1, principal: false },
    });
  });

  it('imagem não principal: a principal atual continua', async () => {
    prisma.variantImage.findFirst.mockResolvedValue({
      id: 2,
      url: URL_R2,
      principal: false,
    });
    tx.variantImage.findMany.mockResolvedValue([
      { id: 1, ordem: 0, principal: true },
      { id: 3, ordem: 2, principal: false },
    ]);

    await service.execute(6, 7, 2);

    expect(tx.variantImage.update).toHaveBeenCalledTimes(1);
    expect(tx.variantImage.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { ordem: 1, principal: false },
    });
  });

  it('imagem inexistente: 404 sem tocar banco nem R2', async () => {
    prisma.variantImage.findFirst.mockResolvedValue(null);

    await expect(service.execute(6, 7, 99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });

  it('falha no banco: o objeto do R2 é preservado', async () => {
    tx.variantImage.delete.mockRejectedValue(new Error('falha no banco'));

    await expect(service.execute(6, 7, 1)).rejects.toThrow('falha no banco');
    expect(imageUpload.deleteUnreferenced).not.toHaveBeenCalled();
  });
});
