import { ValidationPipe } from '@nestjs/common';
import { Prisma, ProductType, SizeGrade } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { CreateProductVariantSizeService } from '../product-variant-size/services/create-product-variant-size.service';
import { DeleteProductVariantSizeService } from '../product-variant-size/services/delete-product-variant-size.service';
import { FindProductService } from '../product/services/find-product.service';
import { UpdateProductService } from '../product/services/update-product.service';
import { ProductRelationsValidator } from '../product/validators/product-relations.validator';
import { StockMovementService } from '../stock/services/stock-movement.service';

import { UpdateSizeGradeDto } from './dto/update-size-grade.dto';
import { FindSizeGradesService } from './services/find-size-grades.service';
import { UpdateSizeGradeService } from './services/update-size-grade.service';
import { gradeDoProduto, tamanhoDaGradeDoProduto } from './size-grade';

type Row = {
  id: number;
  grade: SizeGrade;
  nome: string;
  slug: string;
  codigoFornecedor: string | null;
  ordem: number;
  ativo: boolean;
  especial: boolean;
  adicional: Prisma.Decimal | null;
};

/** Tabela sizes em memória, com os índices únicos e desfazer em caso de erro. */
function criarBanco(emUso: number[] = []) {
  const linha = (
    id: number,
    grade: SizeGrade,
    nome: string,
    ordem: number,
    extra: Partial<Row> = {},
  ): Row => ({
    id,
    grade,
    nome,
    slug: `${grade}-${nome}`.toLowerCase(),
    codigoFornecedor: null,
    ordem,
    ativo: true,
    especial: false,
    adicional: null,
    ...extra,
  });
  let rows: Row[] = [
    linha(1, 'ADULTO', 'P', 1),
    linha(2, 'ADULTO', 'M', 2),
    linha(3, 'ADULTO', 'G', 3),
    linha(6, 'ADULTO', '3XL', 6, { especial: true, codigoFornecedor: 'XXXL' }),
    linha(20, 'INFANTIL', '16', 1, {
      especial: true,
      adicional: new Prisma.Decimal('5.50'),
    }),
  ];
  let proximo = 100;

  const conferirNome = (row: Row) => {
    if (
      rows.some(
        (r) => r.id !== row.id && r.grade === row.grade && r.nome === row.nome,
      )
    ) {
      throw new Error(`índice único: ${row.nome}`);
    }
  };
  const size = {
    findMany: ({ where }: { where?: { grade: SizeGrade } }) =>
      Promise.resolve(
        rows
          .filter((r) => !where || r.grade === where.grade)
          .sort((a, b) => a.ordem - b.ordem)
          .map((r) => ({
            ...r,
            _count: { variantes: emUso.includes(r.id) ? 2 : 0 },
          })),
      ),
    findUnique: ({ where }: { where: { slug: string } }) =>
      Promise.resolve(rows.find((r) => r.slug === where.slug) ?? null),
    deleteMany: jest.fn(({ where }: { where: { id: { in: number[] } } }) => {
      rows = rows.filter((r) => !where.id.in.includes(r.id));
      return Promise.resolve();
    }),
    update: ({
      where,
      data,
    }: {
      where: { id: number };
      data: Partial<Row>;
    }) => {
      const row = { ...rows.find((r) => r.id === where.id)!, ...data };
      conferirNome(row);
      rows = rows.map((r) => (r.id === row.id ? row : r));
      return Promise.resolve(row);
    },
    create: ({ data }: { data: Omit<Row, 'id'> }) => {
      const row = { ...data, id: proximo++ };
      conferirNome(row);
      rows.push(row);
      return Promise.resolve(row);
    },
  };
  const tx = { size, $executeRaw: jest.fn().mockResolvedValue(1) };
  const prisma = {
    ...tx,
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
      const antes = rows.map((r) => ({ ...r }));
      try {
        return await fn(tx);
      } catch (error) {
        rows = antes;
        throw error;
      }
    },
  } as unknown as PrismaService;

  return { prisma, size, tx, grade: (g: SizeGrade) => doGrade(rows, g) };
}

const doGrade = (rows: Row[], grade: SizeGrade) =>
  rows.filter((r) => r.grade === grade).sort((a, b) => a.ordem - b.ordem);

describe('grade definida pelo tipo do produto', () => {
  it('somente KIT_INFANTIL usa a infantil; sem tipo usa a adulto', () => {
    expect(gradeDoProduto(ProductType.KIT_INFANTIL)).toBe('INFANTIL');
    expect(gradeDoProduto(null)).toBe('ADULTO');

    for (const tipo of Object.values(ProductType)) {
      if (tipo !== 'KIT_INFANTIL') expect(gradeDoProduto(tipo)).toBe('ADULTO');
    }

    expect(tamanhoDaGradeDoProduto({ grade: 'INFANTIL' }, 'CLUB')).toBe(false);
  });
});

describe('PUT /sizes/grades/:grade', () => {
  let banco: ReturnType<typeof criarBanco>;
  let service: UpdateSizeGradeService;

  function montar(emUso?: number[]) {
    banco = criarBanco(emUso);
    service = new UpdateSizeGradeService(banco.prisma);
  }

  async function abrir(grade: SizeGrade) {
    const grades = await new FindSizeGradesService(banco.prisma).execute();
    const { versao, tamanhos } = grades.find((g) => g.grade === grade)!;

    const linhas: UpdateSizeGradeDto['tamanhos'] = tamanhos.map(
      ({ id, nome, codigoFornecedor, ativo, especial, adicional }) => ({
        id,
        nome,
        codigoFornecedor,
        ativo,
        especial,
        adicional,
      }),
    );

    return { versao, removidos: [] as number[], tamanhos: linhas };
  }

  const novo = (nome: string, extra = {}) => ({
    id: undefined,
    nome,
    codigoFornecedor: null,
    ativo: true,
    especial: false,
    adicional: null,
    ...extra,
  });

  beforeEach(() => montar());

  it('a leitura devolve as duas grades, com uso e adicional em número', async () => {
    montar([20]);
    const [adulto, infantil] = await new FindSizeGradesService(
      banco.prisma,
    ).execute();

    expect(adulto.grade).toBe('ADULTO');
    expect(adulto.tamanhos.map((t) => t.nome)).toEqual(['P', 'M', 'G', '3XL']);
    expect(infantil.tamanhos).toEqual([
      expect.objectContaining({
        nome: '16',
        adicional: 5.5,
        versoesVinculadas: 2,
      }),
    ]);
  });

  it('inclui, edita, reordena e remove de uma vez; a outra grade não muda', async () => {
    const data = await abrir('ADULTO');
    const [p, m, g, xl3] = data.tamanhos;
    const infantilAntes = banco.grade('INFANTIL');

    const salvo = await service.execute('ADULTO', {
      ...data,
      tamanhos: [xl3, { ...m, nome: 'Médio' }, p, novo('10/12')],
      removidos: [g.id!],
    });

    expect(salvo.tamanhos.map((t) => [t.nome, t.ordem])).toEqual([
      ['3XL', 1],
      ['Médio', 2],
      ['P', 3],
      ['10/12', 4],
    ]);
    // Reordenar não muda quem paga o adicional
    expect(salvo.tamanhos.map((t) => t.especial)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(banco.grade('ADULTO')[3].slug).toBe('10-12');
    // Editar o nome mantém o registro (estoque, SKU e carrinhos apontam a ele)
    expect(banco.grade('ADULTO')[1]).toMatchObject({
      id: 2,
      slug: 'adulto-m',
    });
    expect(banco.grade('INFANTIL')).toEqual(infantilAntes);
  });

  it('o mesmo nome pode existir nas duas grades', async () => {
    const data = await abrir('INFANTIL');
    data.tamanhos.push(
      novo('M'),
      novo('G', { especial: true, adicional: 12.9 }),
    );

    await service.execute('INFANTIL', data);

    expect(banco.grade('INFANTIL').map((r) => [r.nome, r.slug])).toEqual([
      ['16', 'infantil-16'],
      ['M', 'infantil-m'],
      ['G', 'infantil-g'],
    ]);
  });

  it('troca de nomes entre dois tamanhos (M ↔ G)', async () => {
    const data = await abrir('ADULTO');
    data.tamanhos[1].nome = 'G';
    data.tamanhos[2].nome = 'M';

    await service.execute('ADULTO', data);

    expect(banco.grade('ADULTO').map((r) => [r.id, r.nome])).toEqual([
      [1, 'P'],
      [2, 'G'],
      [3, 'M'],
      [6, '3XL'],
    ]);
  });

  it('tamanho em uso não é removido e nada é gravado', async () => {
    montar([3]);
    const data = await abrir('ADULTO');
    data.removidos = [3];
    data.tamanhos = data.tamanhos.filter((t) => t.id !== 3).reverse();
    const antes = banco.grade('ADULTO');

    await expect(service.execute('ADULTO', data)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('O tamanho G está em uso') as string,
    });
    expect(banco.grade('ADULTO')).toEqual(antes);
  });

  it('vinculado durante a gravação (FK do banco): 409, não 500', async () => {
    banco.size.deleteMany.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('fk', {
        code: 'P2003',
        clientVersion: 'teste',
      }),
    );
    const data = await abrir('ADULTO');
    data.removidos = [3];
    data.tamanhos = data.tamanhos.filter((t) => t.id !== 3);

    await expect(service.execute('ADULTO', data)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('grade alterada em outra sessão: 409 CONFLITO_GRADE', async () => {
    const [a, b] = [await abrir('ADULTO'), await abrir('ADULTO')];
    a.tamanhos.reverse();
    await service.execute('ADULTO', a);

    await expect(service.execute('ADULTO', b)).rejects.toMatchObject({
      status: 409,
      response: { code: 'CONFLITO_GRADE' },
    });
    // Trava antes de ler, para duas gravações não lerem a mesma versão
    expect(banco.tx.$executeRaw).toHaveBeenCalled();
  });

  it.each([
    ['tamanho esquecido', (ids: number[]) => ids.slice(1), []],
    ['tamanho de outra grade', (ids: number[]) => [...ids, 20], []],
    ['mantido e removido', (ids: number[]) => ids, [1]],
  ])('%s → 400; nada muda', async (_caso, filtro, removidos) => {
    const data = await abrir('ADULTO');
    const ids = filtro(data.tamanhos.map((t) => t.id!));
    data.tamanhos = ids.map((id) => ({ ...novo(`T${id}`), id }));
    data.removidos = removidos;

    await expect(service.execute('ADULTO', data)).rejects.toMatchObject({
      status: 400,
    });
    expect(banco.grade('ADULTO')).toHaveLength(4);
  });

  it('nome repetido (sem diferenciar maiúsculas) → 400', async () => {
    const data = await abrir('ADULTO');
    data.tamanhos.push(novo('p'));

    await expect(service.execute('ADULTO', data)).rejects.toMatchObject({
      status: 400,
    });
  });

  it('sem adicional descarta o valor próprio', async () => {
    const data = await abrir('INFANTIL');
    data.tamanhos[0].especial = false;

    const salvo = await service.execute('INFANTIL', data);

    expect(salvo.tamanhos[0]).toMatchObject({
      especial: false,
      adicional: null,
    });
  });

  describe('validação do corpo', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    });
    const validar = (item: object) =>
      pipe.transform(
        { versao: 'v', removidos: [], tamanhos: [{ ...novo('P'), ...item }] },
        { type: 'body', metatype: UpdateSizeGradeDto },
      );

    it.each([
      ['nome em branco', { nome: '  ' }],
      ['nome longo', { nome: 'x'.repeat(31) }],
      ['adicional negativo', { adicional: -1 }],
      ['adicional com 3 casas', { adicional: 1.234 }],
      ['ordem enviada', { ordem: 3 }],
    ])('%s → 400', async (_caso, item) => {
      await expect(validar(item)).rejects.toMatchObject({ status: 400 });
    });

    it('espaços do nome são ajustados', async () => {
      const data = (await validar({ nome: ' 4   anos ' })) as {
        tamanhos: { nome: string }[];
      };

      expect(data.tamanhos[0].nome).toBe('4 anos');
    });
  });
});

describe('produto e grade', () => {
  it.each([
    ['KIT_INFANTIL', 'ADULTO'],
    ['CLUB', 'INFANTIL'],
    [null, 'INFANTIL'],
  ])('tipo %s recusa vincular tamanho da grade %s', async (tipo, grade) => {
    const create = jest.fn();
    const service = new CreateProductVariantSizeService(
      {
        productVariant: {
          findFirst: () => Promise.resolve({ id: 7, product: { tipo } }),
        },
        size: {
          findUnique: () =>
            Promise.resolve({ id: 1, nome: 'M', ativo: true, grade }),
        },
        productVariantSize: { create },
      } as unknown as PrismaService,
      {} as StockMovementService,
    );

    await expect(service.execute(1, 7, { sizeId: 1 })).rejects.toMatchObject({
      status: 409,
    });
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ['pedido', { OrderItem: 1, CartItem: 0 }],
    ['carrinho', { OrderItem: 0, CartItem: 1 }],
  ])(
    'tamanho da versão com %s não é desvinculado (409)',
    async (_c, _count) => {
      const apagar = jest.fn();
      const service = new DeleteProductVariantSizeService({
        productVariantSize: {
          findFirst: () =>
            Promise.resolve({
              id: 1,
              estoque: { quantidade: 0, reservado: 0 },
              _count,
            }),
          delete: apagar,
        },
      } as unknown as PrismaService);

      await expect(service.execute(1, 7, 1)).rejects.toMatchObject({
        status: 409,
      });
      expect(apagar).not.toHaveBeenCalled();
    },
  );

  describe('troca de tipo', () => {
    const update = jest.fn((args: { data: object }) =>
      Promise.resolve({ id: 1, ...args.data }),
    );
    const findMany = jest.fn();

    const trocar = (de: ProductType | null, para: ProductType | null) =>
      new UpdateProductService(
        {
          product: {
            findUnique: ({ where }: { where: { id?: number } }) =>
              Promise.resolve(
                where.id ? { id: 1, tipo: de, teamId: 1, folder: 'a' } : null,
              ),
            update,
          },
          productVariantSize: { findMany },
        } as unknown as PrismaService,
        {
          validate: () => Promise.resolve(),
        } as unknown as ProductRelationsValidator,
      ).execute(1, { tipo: para });

    beforeEach(() => {
      update.mockClear();
      findMany.mockReset().mockResolvedValue([]);
    });

    it('com estoque na grade atual → 409 com os tamanhos; nada é gravado', async () => {
      findMany.mockResolvedValue([
        { size: { nome: 'M' } },
        { size: { nome: 'M' } },
        { size: { nome: 'G' } },
      ]);

      await expect(trocar(null, 'KIT_INFANTIL')).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining('M, G') as string,
      });
      expect(update).not.toHaveBeenCalled();
    });

    it('sem estoque → troca; os vínculos não são apagados', async () => {
      await expect(trocar('CLUB', 'KIT_INFANTIL')).resolves.toMatchObject({
        tipo: 'KIT_INFANTIL',
      });
    });

    it('entre tipos da mesma grade nem consulta o estoque', async () => {
      await trocar(null, 'RETRO');

      expect(findMany).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalled();
    });
  });

  it('a loja recebe só os tamanhos da grade do tipo atual', async () => {
    const service = new FindProductService({
      product: {
        findFirst: () =>
          Promise.resolve({
            id: 1,
            tipo: 'KIT_INFANTIL',
            variants: [
              {
                id: 7,
                sizes: [
                  { id: 1, size: { grade: 'ADULTO' } },
                  { id: 2, size: { grade: 'INFANTIL' } },
                ],
              },
            ],
          }),
      },
    } as unknown as PrismaService);

    const product = await service.findOne(1);
    const [variant] = product.variants as { sizes: { id: number }[] }[];

    expect(variant.sizes.map((s) => s.id)).toEqual([2]);
  });
});
