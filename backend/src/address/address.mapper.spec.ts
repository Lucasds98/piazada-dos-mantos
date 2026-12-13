import { Address, Prisma } from '@prisma/client';

import { AddressMapper } from './address.mapper';
import { formatCep, isValidCpf } from './validators/address.validators';

const ADDRESS: Address = {
  id: 7,
  usuarioId: 10,
  apelido: 'Casa',
  destinatario: 'Lucas Teste',
  cpf: '52998224725',
  telefone: '41999998888',
  cepFormatado: '80010-000',
  cep: '80010000',
  endereco: 'Rua XV de Novembro',
  numero: '100',
  complemento: 'Apto 12',
  bairro: 'Centro',
  cidade: 'Curitiba',
  estado: 'PR',
  pais: 'Brasil',
  principal: true,
  createdAt: new Date('2026-10-01T10:00:00Z'),
  updatedAt: new Date('2026-10-01T10:00:00Z'),
};

describe('AddressMapper.toOrderSnapshot (cópia do endereço no pedido)', () => {
  it('copia todos os dados de entrega e mantém a referência ao Address', () => {
    expect(AddressMapper.toOrderSnapshot(ADDRESS)).toEqual({
      enderecoId: 7,
      entregaDestinatario: 'Lucas Teste',
      entregaCpf: '52998224725',
      entregaTelefone: '41999998888',
      entregaCep: '80010-000',
      entregaEndereco: 'Rua XV de Novembro',
      entregaNumero: '100',
      entregaComplemento: 'Apto 12',
      entregaBairro: 'Centro',
      entregaCidade: 'Curitiba',
      entregaEstado: 'PR',
      entregaPais: 'Brasil',
    });
  });

  it('é uma cópia: alterar o endereço depois não altera o snapshot', () => {
    const address = { ...ADDRESS };
    const snapshot = AddressMapper.toOrderSnapshot(address);

    address.endereco = 'Outra rua';
    address.numero = '999';

    expect(snapshot.entregaEndereco).toBe('Rua XV de Novembro');
    expect(snapshot.entregaNumero).toBe('100');
  });

  it('usa o CEP formatado a partir do CEP quando cepFormatado está vazio (dados antigos)', () => {
    expect(
      AddressMapper.toOrderSnapshot({ ...ADDRESS, cepFormatado: null })
        .entregaCep,
    ).toBe('80010000');
  });

  it('mantém opcionais nulos (CPF/telefone/complemento não obrigatórios)', () => {
    const snapshot = AddressMapper.toOrderSnapshot({
      ...ADDRESS,
      cpf: null,
      telefone: null,
      complemento: null,
    });

    expect(snapshot).toMatchObject({
      entregaCpf: null,
      entregaTelefone: null,
      entregaComplemento: null,
    });
  });

  it('a resposta pública não expõe usuarioId', () => {
    expect(AddressMapper.toResponse(ADDRESS)).not.toHaveProperty('usuarioId');
  });
});

describe('validadores de endereço', () => {
  it.each(['52998224725', '11144477735'])('CPF válido %s', (cpf) => {
    expect(isValidCpf(cpf)).toBe(true);
  });

  it.each(['52998224726', '00000000000', '1234567890', 'abcdefghijk'])(
    'CPF inválido %s',
    (cpf) => {
      expect(isValidCpf(cpf)).toBe(false);
    },
  );

  it('formata CEP', () => {
    expect(formatCep('80010000')).toBe('80010-000');
  });
});

describe('snapshot × tipos reais do Prisma (Order / OrderItem)', () => {
  it('o snapshot de endereço compõe um OrderUncheckedCreateInput válido', () => {
    const order: Prisma.OrderUncheckedCreateInput = {
      codigo: 'PZM-20261002-AB12',
      usuarioId: 10,
      subtotal: 169.99,
      total: 169.99,
      ...AddressMapper.toOrderSnapshot(ADDRESS),
    };

    expect(order).toMatchObject({
      enderecoId: 7,
      entregaCep: '80010-000',
      entregaEstado: 'PR',
    });
  });

  it('todas as chaves do snapshot são colunas reais de Order', () => {
    const columns = Object.values(Prisma.OrderScalarFieldEnum) as string[];
    const keys = Object.keys(AddressMapper.toOrderSnapshot(ADDRESS));

    expect(keys.filter((key) => !columns.includes(key))).toEqual([]);
    // E o snapshot cobre todas as colunas entrega* do pedido
    expect(
      columns.filter((column) => column.startsWith('entrega')).sort(),
    ).toEqual(keys.filter((key) => key.startsWith('entrega')).sort());
  });

  it('Order.enderecoId é opcional (pedido não depende do Address)', () => {
    const order: Prisma.OrderUncheckedCreateInput = {
      codigo: 'PZM-20261002-CD34',
      usuarioId: 10,
      subtotal: 0,
      total: 0,
    };

    expect(order.enderecoId).toBeUndefined();
  });

  it('OrderItem tem os campos novos do snapshot do item', () => {
    const item: Prisma.OrderItemUncheckedCreateInput = {
      orderId: 1,
      variantId: 17,
      productSizeId: 15,
      productId: 6,
      nomeProduto: 'Athletico Paranaense 23/24 I',
      sku: 'CAP-23-24-01-M',
      tamanho: 'M',
      variante: 'Torcedor · Manga comprida',
      quantidade: 1,
      precoUnitario: 229.99,
      subtotal: 229.99,
      personalizacao: true,
      patchNome: 'LUCAS',
      patchNumero: '10',
      patchId: 1,
      nomePatch: 'Libertadores',
      precoPatch: 25,
      prazoDias: 30,
    };

    const columns = Object.values(Prisma.OrderItemScalarFieldEnum) as string[];

    expect(columns).toEqual(
      expect.arrayContaining([
        'personalizacao',
        'patchId',
        'nomePatch',
        'precoPatch',
        'prazoDias',
        'patchNome',
        'patchNumero',
      ]),
    );
    expect(item.personalizacao).toBe(true);
  });
});
