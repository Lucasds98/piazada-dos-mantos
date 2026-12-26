import {
  BadRequestException,
  INestApplication,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { PerfilUsuario, Prisma } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';

import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CEP_LOCATION_RESOLVER } from '../shipping/cep-location.resolver';
import { ShippingSettingsService } from '../shipping/services/shipping-settings.service';
import { freteByDistance } from '../shipping/shipping.rules';
import { UsersService } from '../users/users.service';
import { AuthTokenService } from '../auth/auth-token.service';

import { AdminSettingsController } from './admin-settings.controller';
import { FindAdminSettingsService } from './services/find-admin-settings.service';
import { UpdateAdminSettingsService } from './services/update-admin-settings.service';

// Lido pelo JwtStrategy no construtor
process.env.JWT_SECRET = 'segredo-de-teste';

const ADMIN = 1;
const CLIENTE = 10;

type SettingRow = {
  id: number;
  chave: string;
  valor: string;
  descricao: string | null;
  updatedAt: Date;
};

const ORIGINAIS: Array<[string, string]> = [
  ['PERSONALIZACAO_PRECO', '35.00'],
  ['TAMANHO_ESPECIAL_PRECO', '29.99'],
  ['FRETE_GRATIS_ATIVO', 'true'],
  ['FRETE_GRATIS_ACIMA_DE', '300.00'],
  ['FRETE_FAIXA_1_MAX_KM', '7'],
  ['FRETE_FAIXA_1_VALOR', '10.00'],
  ['FRETE_FAIXA_2_MAX_KM', '10'],
  ['FRETE_FAIXA_2_VALOR', '15.00'],
  ['FRETE_FAIXA_3_MAX_KM', '25'],
  ['FRETE_FAIXA_3_VALOR', '20.00'],
  ['FRETE_ORIGEM_CEP', '83321090'],
  ['FRETE_ORIGEM_ENDERECO', 'Rua de Teste, 1, Pinhais/PR'],
  ['FRETE_CIDADES_COBERTURA', 'Curitiba,Pinhais,São José dos Pinhais'],
  // Fora do admin: nunca pode ser lida nem alterada por estas rotas
  ['CHAVE_INTERNA', 'nao-mostrar'],
];

/** Prisma em memória: somente o que os services e o JwtStrategy usam. */
function createDatabase() {
  let relogio = Date.parse('2026-10-03T00:54:12.000Z');
  const agora = () => new Date((relogio += 1000));

  const settings: SettingRow[] = ORIGINAIS.map(([chave, valor], index) => ({
    id: index + 1,
    chave,
    valor,
    descricao: `descrição de ${chave}`,
    updatedAt: agora(),
  }));

  const usuarios = [
    {
      id: ADMIN,
      email: 'admin@teste.local',
      perfil: PerfilUsuario.ADMIN,
      ativo: true,
      tokenVersion: 0,
    },
    {
      id: CLIENTE,
      email: 'cliente@teste.local',
      perfil: PerfilUsuario.CUSTOMER,
      ativo: true,
      tokenVersion: 0,
    },
  ];

  const pick = (row: SettingRow) => ({
    chave: row.chave,
    valor: row.valor,
    updatedAt: row.updatedAt,
  });

  const upsert = jest.fn(
    ({
      where,
      update,
      create,
    }: {
      where: { chave: string };
      update: { valor: string };
      create: { chave: string; valor: string; descricao: string };
    }) => {
      const row = settings.find((s) => s.chave === where.chave);

      if (row) {
        Object.assign(row, update, { updatedAt: agora() });
        return Promise.resolve(row);
      }

      const novo = { id: settings.length + 1, ...create, updatedAt: agora() };
      settings.push(novo);
      return Promise.resolve(novo);
    },
  );

  // SELECT ... WHERE chave IN (...) FOR UPDATE
  // tx.$queryRaw`... IN (${Prisma.join(chaves)}) FOR UPDATE` (tagged template)
  const queryRaw = jest.fn(
    (strings: TemplateStringsArray, ...values: Prisma.Sql[]) => {
      const chaves = values[0].values as string[];

      return Promise.resolve(
        settings.filter((s) => chaves.includes(s.chave)).map(pick),
      );
    },
  );

  const prisma = {
    usuario: {
      // JwtStrategy busca o usuário do token pelo id (sub)
      findUnique: ({ where }: { where: { id: number } }) =>
        Promise.resolve(usuarios.find((u) => u.id === where.id) ?? null),
    },
    setting: {
      findMany: jest.fn(({ where }: { where: { chave: { in: string[] } } }) =>
        Promise.resolve(
          settings.filter((s) => where.chave.in.includes(s.chave)).map(pick),
        ),
      ),
      // Usado pelo SettingsService (frete)
      findUnique: ({ where }: { where: { chave: string } }) =>
        Promise.resolve(settings.find((s) => s.chave === where.chave) ?? null),
      upsert,
    },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({ $queryRaw: queryRaw, setting: { upsert } }),
    ),
  };

  const valorDe = (chave: string) =>
    settings.find((s) => s.chave === chave)?.valor;

  return { settings, prisma, upsert, queryRaw, valorDe };
}

describe('Configurações (/admin/settings)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  let db: ReturnType<typeof createDatabase>;
  let shipping: ShippingSettingsService;

  const locate = jest.fn((cep: string) => {
    if (cep === '00000000') {
      return Promise.reject(new BadRequestException('CEP não encontrado.'));
    }

    if (cep === '99999999') {
      return Promise.reject(new ServiceUnavailableException('fora do ar'));
    }

    return Promise.resolve({
      latitude: -25.5,
      longitude: -49.2,
      cidade: 'Curitiba',
      uf: 'PR',
    });
  });

  const tokenOf = (id: number) => {
    const user = id === ADMIN ? 'admin@teste.local' : 'cliente@teste.local';

    return `Bearer ${jwt.sign({ sub: id, email: user, tv: 0 })}`;
  };

  const server = () => request(app.getHttpServer());
  const get = (as = ADMIN) =>
    server().get('/admin/settings').set('Authorization', tokenOf(as));
  const patch = (body: object, as = ADMIN) =>
    server()
      .patch('/admin/settings')
      .set('Authorization', tokenOf(as))
      .send(body);

  type Resposta = {
    valores: Record<string, unknown>;
    versao: string;
    ausentes: string[];
    invalidas: string[];
  };
  const bodyOf = (response: request.Response) => response.body as Resposta;
  const messageOf = (response: request.Response) =>
    (response.body as { message: string | string[] }).message;
  const versaoAtual = async () => bodyOf(await get().expect(200)).versao;

  beforeEach(async () => {
    db = createDatabase();
    locate.mockClear();

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [AdminSettingsController],
      providers: [
        JwtStrategy,
        UsersService,
        AuthTokenService,
        FindAdminSettingsService,
        UpdateAdminSettingsService,
        SettingsService,
        ShippingSettingsService,
        { provide: CEP_LOCATION_RESOLVER, useValue: { locate } },
        { provide: PrismaService, useValue: db.prisma },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    // Mesmo pipe global do main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    jwt = moduleRef.get(JwtService);
    shipping = moduleRef.get(ShippingSettingsService);
  });

  afterEach(async () => {
    await app.close();
  });

  describe('autorização (backend)', () => {
    it.each(['get', 'patch'] as const)('%s sem token → 401', async (method) => {
      await server()[method]('/admin/settings').expect(401);
    });

    it('CUSTOMER → 403 ao ler e ao gravar; nada é gravado', async () => {
      await get(CLIENTE).expect(403);

      const response = await patch(
        { versao: 'x', freteGratisAcimaDe: 0 },
        CLIENTE,
      ).expect(403);

      expect(messageOf(response)).toBe('Acesso restrito a administradores.');
      expect(db.prisma.$transaction).not.toHaveBeenCalled();
      expect(db.valorDe('FRETE_GRATIS_ACIMA_DE')).toBe('300.00');
    });
  });

  describe('leitura', () => {
    it('valores tipados das 13 chaves conhecidas + versão; nenhuma outra chave', async () => {
      const body = bodyOf(await get().expect(200));

      expect(body.valores).toEqual({
        personalizacaoPreco: 35,
        tamanhoEspecialPreco: 29.99,
        freteGratisAtivo: true,
        freteGratisAcimaDe: 300,
        faixa1MaxKm: 7,
        faixa1Valor: 10,
        faixa2MaxKm: 10,
        faixa2Valor: 15,
        faixa3MaxKm: 25,
        faixa3Valor: 20,
        origemCep: '83321090',
        origemEndereco: 'Rua de Teste, 1, Pinhais/PR',
        cidadesCobertura: ['Curitiba', 'Pinhais', 'São José dos Pinhais'],
      });
      expect(body.versao).toMatch(/^[0-9a-f]{32}$/);
      expect(body.ausentes).toEqual([]);
      expect(body.invalidas).toEqual([]);
      expect(JSON.stringify(body)).not.toContain('CHAVE_INTERNA');
      expect(JSON.stringify(body)).not.toContain('nao-mostrar');
    });

    it('chave ausente ou ilegível é sinalizada', async () => {
      db.settings.splice(
        db.settings.findIndex((s) => s.chave === 'TAMANHO_ESPECIAL_PRECO'),
        1,
      );
      db.settings.find((s) => s.chave === 'FRETE_FAIXA_3_VALOR')!.valor = 'abc';

      const body = bodyOf(await get().expect(200));

      expect(body.ausentes).toEqual(['tamanhoEspecialPreco']);
      expect(body.invalidas).toEqual(['faixa3Valor']);
      expect(body.valores.faixa3Valor).toBeNull();
    });

    it('banco vazio: grátis desligado; opcionais não são pendência', async () => {
      db.settings.splice(0);

      const body = bodyOf(await get().expect(200));

      expect(body.valores.freteGratisAtivo).toBe(false);
      expect(body.valores.cidadesCobertura).toHaveLength(29);
      expect(body.ausentes).toEqual([
        'personalizacaoPreco',
        'tamanhoEspecialPreco',
        'faixa1MaxKm',
        'faixa1Valor',
        'faixa2MaxKm',
        'faixa2Valor',
        'faixa3MaxKm',
        'faixa3Valor',
        'origemCep',
        'origemEndereco',
      ]);
    });
  });

  describe('gravação individual (banco sem nenhuma configuração)', () => {
    beforeEach(() => {
      db.settings.splice(0);
    });

    it.each([
      [{ faixa1Valor: 10 }, 'FRETE_FAIXA_1_VALOR', '10.00'],
      [{ faixa3MaxKm: 25 }, 'FRETE_FAIXA_3_MAX_KM', '25'],
      [{ origemCep: '80010-000' }, 'FRETE_ORIGEM_CEP', '80010000'],
      [
        { origemEndereco: ' Rua de Teste, 2 ' },
        'FRETE_ORIGEM_ENDERECO',
        'Rua de Teste, 2',
      ],
      [{ freteGratisAcimaDe: 400 }, 'FRETE_GRATIS_ACIMA_DE', '400.00'],
      [{ freteGratisAtivo: false }, 'FRETE_GRATIS_ATIVO', 'false'],
      [{ personalizacaoPreco: 35 }, 'PERSONALIZACAO_PRECO', '35.00'],
    ])('%j grava só a própria chave', async (campos, chave, valor) => {
      await patch({ versao: await versaoAtual(), ...campos }).expect(200);

      expect(db.settings.map((s) => [s.chave, s.valor])).toEqual([
        [chave, valor],
      ]);
    });

    it('ligar o frete grátis sem valor → 400; junto com o valor → 200', async () => {
      const response = await patch({
        versao: await versaoAtual(),
        freteGratisAtivo: true,
      }).expect(400);

      expect(messageOf(response)).toContain('Frete grátis acima de');
      expect(db.settings).toHaveLength(0);

      await patch({
        versao: await versaoAtual(),
        freteGratisAtivo: true,
        freteGratisAcimaDe: 400,
      }).expect(200);
      expect(db.valorDe('FRETE_GRATIS_ATIVO')).toBe('true');
    });
  });

  describe('gravação', () => {
    it('grava no formato atual, só o que mudou, e o frete continua válido', async () => {
      const versao = await versaoAtual();

      const response = await patch({
        versao,
        freteGratisAcimaDe: 349.9,
        faixa1MaxKm: 8,
        faixa2Valor: 15, // igual ao atual → não regrava
        origemCep: '83321-090',
        cidadesCobertura: [' Curitiba ', 'Pinhais', 'curitiba', 'Colombo'],
      }).expect(200);

      expect(db.valorDe('FRETE_GRATIS_ACIMA_DE')).toBe('349.90');
      expect(db.valorDe('FRETE_FAIXA_1_MAX_KM')).toBe('8');
      expect(db.valorDe('FRETE_CIDADES_COBERTURA')).toBe(
        'Curitiba,Pinhais,Colombo',
      );
      expect(
        db.upsert.mock.calls.map(([arg]) => arg.where.chave).sort(),
      ).toEqual([
        'FRETE_CIDADES_COBERTURA',
        'FRETE_FAIXA_1_MAX_KM',
        'FRETE_GRATIS_ACIMA_DE',
      ]);
      expect(locate).toHaveBeenCalledWith('83321090');

      const body = bodyOf(response);
      expect(body.versao).not.toBe(versao);
      expect(body.valores.freteGratisAcimaDe).toBe(349.9);

      // A configuração gravada é aceita pela fonte única do frete
      await expect(shipping.get()).resolves.toMatchObject({
        freteGratisAcimaDe: 349.9,
        faixa1MaxKm: 8,
        faixa2MaxKm: 10,
        origemCep: '83321090',
        cidadesCobertura: ['curitiba', 'pinhais', 'colombo'],
      });
    });

    it('preços de personalização e tamanho especial', async () => {
      await patch({
        versao: await versaoAtual(),
        personalizacaoPreco: 40,
        tamanhoEspecialPreco: 0,
      }).expect(200);

      expect(db.valorDe('PERSONALIZACAO_PRECO')).toBe('40.00');
      expect(db.valorDe('TAMANHO_ESPECIAL_PRECO')).toBe('0.00');
    });

    it.each([
      ['JWT_SECRET', 'x'],
      ['chave', 'FRETE_GRATIS_ACIMA_DE'],
      ['FRETE_GRATIS_ACIMA_DE', '0'],
      ['CHAVE_INTERNA', 'y'],
      ['descricao', 'z'],
    ])('chave não autorizada %s → 400 e nada gravado', async (campo, valor) => {
      const response = await patch({
        versao: await versaoAtual(),
        freteGratisAcimaDe: 1,
        [campo]: valor,
      }).expect(400);

      expect(messageOf(response)).toEqual([
        `property ${campo} should not exist`,
      ]);
      expect(db.prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([
      [{ freteGratisAcimaDe: null }, 'Frete grátis: informe um valor em reais'],
      [
        { freteGratisAcimaDe: '300' },
        'Frete grátis: informe um valor em reais',
      ],
      [{ faixa1Valor: -1 }, 'Faixa 1: o valor não pode ser negativo.'],
      [
        { personalizacaoPreco: 10.555 },
        'Personalização: informe um valor em reais',
      ],
      [{ faixa3Valor: 100000 }, 'Faixa 3: o valor máximo é R$ 99999.99.'],
      [{ faixa2MaxKm: 0 }, 'Faixa 2: a distância deve ser maior que zero.'],
      [{ faixa2MaxKm: 501 }, 'Faixa 2: a distância máxima é 500 km.'],
      [{ faixa3MaxKm: 25.1 }, 'Faixa 3: a distância máxima é 25 km.'],
      [{ freteGratisAtivo: 'true' }, 'Frete grátis: informe se está ligado'],
      [{ freteGratisAtivo: null }, 'Frete grátis: informe se está ligado'],
      [{ origemEndereco: '  ' }, 'Informe o endereço de origem.'],
      [{ origemCep: '8332' }, 'CEP de origem inválido. Informe 8 dígitos.'],
      [{ origemCep: '' }, 'CEP de origem inválido. Informe 8 dígitos.'],
      [{ cidadesCobertura: [] }, 'Informe ao menos uma cidade atendida.'],
      [
        { cidadesCobertura: 'Curitiba' },
        'Informe a lista de cidades atendidas.',
      ],
      [{ cidadesCobertura: ['Curitiba, Pinhais'] }, 'Nome de cidade inválido'],
      [{ cidadesCobertura: ['  '] }, 'Nome de cidade inválido'],
    ])('validação %j → 400', async (campos, mensagem) => {
      const response = await patch({
        versao: await versaoAtual(),
        ...campos,
      }).expect(400);

      expect(String(messageOf(response))).toContain(mensagem);
      expect(db.upsert).not.toHaveBeenCalled();
    });

    it('faixa 1 precisa ser menor que a faixa 2 (considerando o valor atual)', async () => {
      const response = await patch({
        versao: await versaoAtual(),
        faixa1MaxKm: 10,
      }).expect(400);

      expect(messageOf(response)).toBe(
        'A distância máxima da faixa 1 deve ser menor que a da faixa 2.',
      );
      expect(db.upsert).not.toHaveBeenCalled();
    });

    it('faixa 2 precisa ser menor que a faixa 3', async () => {
      const response = await patch({
        versao: await versaoAtual(),
        faixa3MaxKm: 10,
      }).expect(400);

      expect(messageOf(response)).toBe(
        'A distância máxima da faixa 2 deve ser menor que a da faixa 3.',
      );
    });

    describe('faixas: preço não diminui com a distância', () => {
      it.each([
        [
          { faixa1Valor: 16 },
          'O valor da faixa 1 deve ser menor ou igual ao da faixa 2.',
        ],
        [
          { faixa3Valor: 14.99 },
          'O valor da faixa 2 deve ser menor ou igual ao da faixa 3.',
        ],
        [
          { faixa2Valor: 25 },
          'O valor da faixa 2 deve ser menor ou igual ao da faixa 3.',
        ],
      ])(
        '%j (comparado aos valores atuais) → 400',
        async (campos, mensagem) => {
          const response = await patch({
            versao: await versaoAtual(),
            ...campos,
          }).expect(400);

          expect(messageOf(response)).toBe(mensagem);
          expect(db.upsert).not.toHaveBeenCalled();
        },
      );

      it('várias regras violadas → todas as mensagens', async () => {
        const response = await patch({
          versao: await versaoAtual(),
          faixa1MaxKm: 12,
          faixa1Valor: 30,
          faixa3Valor: 1,
        }).expect(400);

        expect(messageOf(response)).toEqual([
          'A distância máxima da faixa 1 deve ser menor que a da faixa 2.',
          'O valor da faixa 1 deve ser menor ou igual ao da faixa 2.',
          'O valor da faixa 2 deve ser menor ou igual ao da faixa 3.',
        ]);
      });

      it('valores iguais entre faixas são aceitos', async () => {
        await patch({
          versao: await versaoAtual(),
          faixa1Valor: 15,
          faixa2Valor: 15,
          faixa3Valor: 15,
        }).expect(200);

        expect(db.valorDe('FRETE_FAIXA_1_VALOR')).toBe('15.00');
      });

      it('compatível com a cotação: limites inclusivos e acima da faixa 3 sem valor', async () => {
        await patch({
          versao: await versaoAtual(),
          faixa1MaxKm: 7.5,
          faixa2MaxKm: 12,
          faixa1Valor: 9,
          faixa2Valor: 14,
          faixa3Valor: 19.9,
        }).expect(200);

        const config = await shipping.get();
        const faixa = (km: number) => freteByDistance(km, config);

        expect(faixa(0)).toEqual({ faixa: 'FAIXA_1', frete: 9 });
        expect(faixa(7.5)).toEqual({ faixa: 'FAIXA_1', frete: 9 });
        expect(faixa(7.51)).toEqual({ faixa: 'FAIXA_2', frete: 14 });
        expect(faixa(12)).toEqual({ faixa: 'FAIXA_2', frete: 14 });
        expect(faixa(12.01)).toEqual({ faixa: 'FAIXA_3', frete: 19.9 });
        expect(faixa(25)).toEqual({ faixa: 'FAIXA_3', frete: 19.9 });
        expect(faixa(25.01)).toBeNull();

        // Monótono: o frete nunca diminui quando a distância aumenta
        const fretes = [0, 3, 7.5, 7.6, 10, 12, 12.5, 25].map(
          (km) => faixa(km)!.frete,
        );
        expect(fretes).toEqual([...fretes].sort((a, b) => a - b));
      });
    });

    it('CEP de origem inexistente → 400; provedor fora → 503; nada gravado', async () => {
      const versao = await versaoAtual();

      expect(
        messageOf(await patch({ versao, origemCep: '00000000' }).expect(400)),
      ).toBe('CEP de origem não encontrado. Confira o CEP da loja.');
      await patch({ versao, origemCep: '99999999' }).expect(503);

      expect(db.prisma.$transaction).not.toHaveBeenCalled();
      expect(db.valorDe('FRETE_ORIGEM_CEP')).toBe('83321090');
    });

    it('conflito: alterado por outro admin depois de aberto → 409 e nada gravado', async () => {
      const versaoAberta = await versaoAtual();

      await patch({ versao: versaoAberta, faixa3Valor: 22 }).expect(200);
      db.upsert.mockClear();

      const response = await patch({
        versao: versaoAberta,
        faixa3Valor: 25,
      }).expect(409);

      expect(response.body).toMatchObject({ code: 'CONFLITO_CONFIGURACAO' });
      expect(db.upsert).not.toHaveBeenCalled();
      expect(db.valorDe('FRETE_FAIXA_3_VALOR')).toBe('22.00');
    });

    it('sem versão → 400; sem nenhuma alteração → 400', async () => {
      await patch({ freteGratisAcimaDe: 1 }).expect(400);

      const response = await patch({ versao: await versaoAtual() }).expect(400);
      expect(messageOf(response)).toBe('Nenhuma alteração informada.');
    });

    it('chave ausente no banco é criada com a descrição conhecida', async () => {
      db.settings.splice(
        db.settings.findIndex((s) => s.chave === 'TAMANHO_ESPECIAL_PRECO'),
        1,
      );

      const body = bodyOf(
        await patch({
          versao: await versaoAtual(),
          tamanhoEspecialPreco: 25,
        }).expect(200),
      );

      expect(body.ausentes).toEqual([]);
      expect(
        db.settings.find((s) => s.chave === 'TAMANHO_ESPECIAL_PRECO'),
      ).toMatchObject({
        valor: '25.00',
        descricao: 'Valor adicional para tamanhos acima de XXL',
      });
    });

    it('a trava cobre exatamente as 13 chaves do admin', async () => {
      await patch({ versao: await versaoAtual(), faixa1Valor: 11 }).expect(200);

      const [strings, chaves] = db.queryRaw.mock.calls[0];
      expect(strings.join('?')).toContain('FOR UPDATE');
      expect(chaves.values).toHaveLength(13);
      expect(chaves.values).not.toContain('CHAVE_INTERNA');
    });
  });
});
