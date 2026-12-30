import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDto } from '../dto/create-product.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { ProductRelationsValidator } from '../validators/product-relations.validator';
import { CreateProductService } from './create-product.service';
import { UpdateProductService } from './update-product.service';

const ATHLETICO = 1;
const ATLETICO_MG = 2;
const FLAMENGO = 3;
const PASTA = '24-25-01';

const EM_USO = {
  code: 'PASTA_DUPLICADA',
  message:
    'Este código de pasta já está cadastrado para este time. Informe outro código.',
};

type Linha = {
  id: number;
  slug: string;
  teamId: number;
  folder: string;
  sku?: string;
  deletedAt: Date | null;
};
type Dados = Partial<Omit<Linha, 'id'>>;

const erroUnico = (target: string[]) =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'teste',
    meta: { target },
  });

/** Tabela em memória com os índices do schema (nenhum banco é acessado). */
function criarServicos({ verificacaoCega = false } = {}) {
  const linhas: Linha[] = [];

  function garantirIndices(linha: Linha) {
    for (const outra of linhas) {
      if (outra.id === linha.id) continue;
      if (outra.slug === linha.slug) throw erroUnico(['slug']);
      if (outra.teamId === linha.teamId && outra.folder === linha.folder) {
        throw erroUnico(['teamId', 'folder']);
      }
    }
  }

  const product = {
    findUnique: jest.fn(
      ({
        where,
      }: {
        where: {
          id?: number;
          slug?: string;
          teamId_folder?: { teamId: number; folder: string };
        };
      }) => {
        const chave = where.teamId_folder;

        // Simula a corrida: na hora da verificação o outro ainda não existia
        if (chave && verificacaoCega) return Promise.resolve(null);

        return Promise.resolve(
          linhas.find((linha) =>
            chave
              ? linha.teamId === chave.teamId && linha.folder === chave.folder
              : linha.id === where.id || linha.slug === where.slug,
          ) ?? null,
        );
      },
    ),
    // Verificações de slug e de SKU, que valem para a loja inteira
    findFirst: jest.fn(
      ({
        where,
      }: {
        where: { sku?: string; slug?: string; NOT?: { id: number } };
      }) =>
        Promise.resolve(
          linhas.find(
            (linha) =>
              linha.id !== where.NOT?.id &&
              (where.sku ? linha.sku === where.sku : linha.slug === where.slug),
          ) ?? null,
        ),
    ),
    create: jest.fn(({ data }: { data: Dados }) =>
      Promise.resolve().then(() => {
        const linha = {
          deletedAt: null,
          ...data,
          id: linhas.length + 1,
        } as Linha;

        garantirIndices(linha);
        linhas.push(linha);
        return linha;
      }),
    ),
    update: jest.fn(({ where, data }: { where: { id: number }; data: Dados }) =>
      Promise.resolve().then(() => {
        const indice = linhas.findIndex((linha) => linha.id === where.id);
        const linha = { ...linhas[indice], ...data };

        garantirIndices(linha);
        linhas[indice] = linha;
        return linha;
      }),
    ),
  };

  const prisma = { product } as unknown as PrismaService;
  const relations = {
    validate: () => Promise.resolve(),
  } as unknown as ProductRelationsValidator;

  return {
    linhas,
    product,
    create: new CreateProductService(prisma, relations),
    update: new UpdateProductService(prisma, relations),
  };
}

let contador = 0;
const novo = (teamId: number, folder = PASTA) =>
  ({
    nome: 'Camisa Fictícia',
    slug: `camisa-ficticia-${++contador}`,
    folder,
    teamId,
    brandId: 1,
    categoryId: 1,
  }) as CreateProductDto;

async function conflito(promessa: Promise<unknown>) {
  const erro: unknown = await promessa.catch((e: unknown) => e);

  expect(erro).toBeInstanceOf(ConflictException);
  return (erro as ConflictException).getResponse();
}

describe('Código da pasta único por time', () => {
  test('criação: o mesmo código em times diferentes é permitido', async () => {
    const { create, linhas } = criarServicos();

    await create.execute(novo(ATHLETICO));
    await create.execute(novo(ATLETICO_MG));
    await create.execute(novo(FLAMENGO));

    expect(linhas).toHaveLength(3);
  });

  test('criação: repetir no mesmo time é 409 e nada é gravado', async () => {
    const { create, linhas, product } = criarServicos();

    await create.execute(novo(ATHLETICO));

    expect(await conflito(create.execute(novo(ATHLETICO)))).toMatchObject(
      EM_USO,
    );
    expect(product.create).toHaveBeenCalledTimes(1);
    expect(linhas).toHaveLength(1);
  });

  test('cadastros simultâneos: a recusa do banco vira o mesmo 409', async () => {
    const { create, linhas } = criarServicos({ verificacaoCega: true });

    await create.execute(novo(ATHLETICO));

    expect(await conflito(create.execute(novo(ATHLETICO)))).toMatchObject(
      EM_USO,
    );
    expect(linhas).toHaveLength(1);
  });

  test('outra violação de índice não vira erro de pasta', async () => {
    const { create, product } = criarServicos();

    product.create.mockRejectedValueOnce(erroUnico(['slug']));

    await expect(create.execute(novo(ATHLETICO))).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  test('código de produto excluído: 409 explica o motivo', async () => {
    const { create, linhas } = criarServicos();

    await create.execute(novo(ATHLETICO));
    linhas[0].deletedAt = new Date();

    expect(await conflito(create.execute(novo(ATHLETICO)))).toMatchObject({
      code: 'PASTA_DUPLICADA',
      message: expect.stringContaining('produto excluído') as string,
    });
  });

  describe('SKU e código da pasta são regras separadas', () => {
    const comSku = (teamId: number, sku: string) => ({ ...novo(teamId), sku });

    test.each([
      ['sem SKU nos dois', '', ''],
      ['SKU só no primeiro, igual à pasta', PASTA, ''],
      ['SKUs diferentes', 'CAP-24-25-01', 'CAM-24-25-01'],
    ])(
      'Athletico-PR e Atlético-MG com 24-25-01: permitido (%s)',
      async (_nome, primeiro, segundo) => {
        const { create, linhas } = criarServicos();

        await create.execute(comSku(ATHLETICO, primeiro));
        await create.execute(comSku(ATLETICO_MG, segundo));

        expect(linhas.map(({ teamId, folder }) => [teamId, folder])).toEqual([
          [ATHLETICO, PASTA],
          [ATLETICO_MG, PASTA],
        ]);
      },
    );

    // Caso relatado: a pasta era aceita, mas foi digitada também no SKU
    test('mesmo SKU em times diferentes: recusado pela regra do SKU', async () => {
      const { create, product } = criarServicos();

      await create.execute(comSku(ATHLETICO, PASTA));

      await expect(create.execute(comSku(ATLETICO_MG, PASTA))).rejects.toThrow(
        'Já existe um produto com este SKU.',
      );
      expect(product.create).toHaveBeenCalledTimes(1);
    });

    test('SKUs diferentes não liberam a pasta repetida no mesmo time', async () => {
      const { create, linhas } = criarServicos();

      await create.execute(comSku(ATHLETICO, 'CAP-1'));

      expect(
        await conflito(create.execute(comSku(ATHLETICO, 'CAP-2'))),
      ).toMatchObject(EM_USO);
      expect(linhas).toHaveLength(1);
    });
  });

  describe('edição', () => {
    async function comTresProdutos(opcoes = {}) {
      const servicos = criarServicos(opcoes);

      await servicos.create.execute(novo(ATHLETICO)); // 1
      await servicos.create.execute(novo(ATHLETICO, '24-25-02')); // 2
      await servicos.create.execute(novo(FLAMENGO)); // 3
      return servicos;
    }

    test('salvar mantendo time e código não conflita consigo mesmo', async () => {
      const { update } = await comTresProdutos();

      await expect(
        update.execute(1, { teamId: ATHLETICO, folder: PASTA }),
      ).resolves.toBeDefined();
      await expect(
        update.execute(1, { nome: 'Outro nome' }),
      ).resolves.toBeDefined();
    });

    test('trocar só o código para um já usado no time é 409', async () => {
      const { update, linhas } = await comTresProdutos();

      expect(
        await conflito(update.execute(2, { folder: PASTA })),
      ).toMatchObject(EM_USO);
      expect(linhas[1].folder).toBe('24-25-02');
    });

    test('trocar só o time para um que já usa o código é 409', async () => {
      const { update, linhas } = await comTresProdutos();

      expect(
        await conflito(update.execute(1, { teamId: FLAMENGO })),
      ).toMatchObject(EM_USO);
      expect(linhas[0].teamId).toBe(ATHLETICO);
    });

    test('mudar para um time sem esse código é permitido', async () => {
      const { update, linhas } = await comTresProdutos();

      await update.execute(1, { teamId: ATLETICO_MG });

      expect(linhas[0]).toMatchObject({ teamId: ATLETICO_MG, folder: PASTA });
    });

    test('edições simultâneas: a recusa do banco vira o mesmo 409', async () => {
      const { update } = await comTresProdutos({ verificacaoCega: true });

      expect(
        await conflito(update.execute(2, { folder: PASTA })),
      ).toMatchObject(EM_USO);
    });
  });

  test.each([CreateProductDto, UpdateProductDto])(
    'DTO %p: espaços nas pontas não burlam a regra; vazio é recusado',
    async (Dto) => {
      const comEspacos = plainToInstance(Dto as typeof CreateProductDto, {
        ...novo(ATHLETICO, ` ${PASTA} `),
      });
      const vazio = plainToInstance(Dto as typeof CreateProductDto, {
        ...novo(ATHLETICO, '   '),
      });

      expect(comEspacos.folder).toBe(PASTA);
      expect(await validate(comEspacos)).toHaveLength(0);
      expect((await validate(vazio)).map((erro) => erro.property)).toEqual([
        'folder',
      ]);
    },
  );
});
