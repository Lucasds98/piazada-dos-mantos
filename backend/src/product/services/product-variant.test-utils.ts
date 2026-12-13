import { PrismaService } from '../../prisma/prisma.service';

/**
 * Prisma simulado para os testes dos services de variante.
 * Apenas os métodos usados pelos services são mockados.
 */
export function createPrismaMock() {
  const prisma = {
    product: { findFirst: jest.fn() },
    productVariant: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    productVariantSize: {
      count: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    size: { findUnique: jest.fn() },
    stock: { count: jest.fn(), create: jest.fn(), update: jest.fn() },
    stockMovement: { create: jest.fn() },
    productPatch: { count: jest.fn() },
    productVariantPhoto: { count: jest.fn() },
    cartItem: { count: jest.fn() },
    orderItem: { count: jest.fn() },
    $transaction: jest.fn(),
  };

  // Transações interativas executam o callback com o próprio mock
  prisma.$transaction.mockImplementation(
    (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );

  return prisma;
}

export type PrismaMock = ReturnType<typeof createPrismaMock>;

export function asPrismaService(mock: PrismaMock): PrismaService {
  return mock as unknown as PrismaService;
}
