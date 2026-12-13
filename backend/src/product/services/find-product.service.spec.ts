import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

import { FindProductService } from './find-product.service';

describe('FindProductService.findAll', () => {
  const findMany = jest.fn();

  const service = new FindProductService({
    product: { findMany },
  } as unknown as PrismaService);

  function product(variants: unknown[]) {
    return {
      id: 1,
      nome: 'Camisa Teste',
      images: [],
      variants,
    };
  }

  beforeEach(() => {
    findMany.mockReset();
  });

  it('busca as versões ativas na ordem da página do produto, com preço e capa', async () => {
    findMany.mockResolvedValue([]);

    await service.findAll();

    const [args] = findMany.mock.calls[0] as [
      { include: { variants: Record<string, unknown> } },
    ];

    expect(args.include.variants).toEqual({
      where: { ativo: true },
      orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        preco: true,
        images: {
          orderBy: [{ principal: 'desc' }, { ordem: 'asc' }, { id: 'asc' }],
          take: 1,
          select: { url: true },
        },
      },
    });
  });

  it('mantém o filtro por time', async () => {
    findMany.mockResolvedValue([]);

    await service.findAll(5);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null, teamId: 5 } }),
    );
  });

  it('devolve todas as versões com o preço, inclusive sem preço', async () => {
    const variants = [
      {
        id: 10,
        preco: new Prisma.Decimal('159.99'),
        images: [{ url: '/a.jpg' }],
      },
      { id: 11, preco: new Prisma.Decimal('189.99'), images: [] },
      { id: 12, preco: null, images: [] },
    ];

    findMany.mockResolvedValue([product(variants)]);

    const [result] = await service.findAll();

    expect(result.variants).toEqual(variants);
  });
});
