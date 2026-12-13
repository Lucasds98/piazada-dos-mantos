import { Address, Prisma } from '@prisma/client';

/**
 * Cópia do endereço gravada no pedido (colunas entrega* de Order).
 * Alterar ou excluir o Address depois não muda pedidos antigos.
 */
export interface OrderAddressSnapshot {
  enderecoId: number;
  entregaDestinatario: string;
  entregaCpf: string | null;
  entregaTelefone: string | null;
  entregaCep: string;
  entregaEndereco: string;
  entregaNumero: string;
  entregaComplemento: string | null;
  entregaBairro: string;
  entregaCidade: string;
  entregaEstado: string;
  entregaPais: string;
}

export class AddressMapper {
  static toResponse(address: Address) {
    return {
      id: address.id,
      apelido: address.apelido,
      destinatario: address.destinatario,
      cpf: address.cpf,
      telefone: address.telefone,
      cep: address.cep,
      cepFormatado: address.cepFormatado,
      endereco: address.endereco,
      numero: address.numero,
      complemento: address.complemento,
      bairro: address.bairro,
      cidade: address.cidade,
      estado: address.estado,
      pais: address.pais,
      principal: address.principal,
      createdAt: address.createdAt,
      updatedAt: address.updatedAt,
    };
  }

  static toList(addresses: Address[]) {
    return addresses.map((address) => AddressMapper.toResponse(address));
  }

  /** Snapshot do endereço escolhido no checkout (usado na criação do pedido). */
  static toOrderSnapshot(address: Address): OrderAddressSnapshot {
    return {
      enderecoId: address.id,
      entregaDestinatario: address.destinatario,
      entregaCpf: address.cpf,
      entregaTelefone: address.telefone,
      entregaCep: address.cepFormatado ?? address.cep,
      entregaEndereco: address.endereco,
      entregaNumero: address.numero,
      entregaComplemento: address.complemento,
      entregaBairro: address.bairro,
      entregaCidade: address.cidade,
      entregaEstado: address.estado,
      entregaPais: address.pais,
      // Falha na compilação se alguma coluna não existir em Order
    } satisfies Partial<Prisma.OrderUncheckedCreateInput>;
  }
}
