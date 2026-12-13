import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { AddressMapper } from '../address.mapper';
import { CreateAddressDto } from '../dto/create-address.dto';
import { formatCep } from '../validators/address.validators';

@Injectable()
export class CreateAddressService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cadastra um endereço do usuário. O primeiro endereço é sempre o
   * principal; marcar outro como principal desmarca o anterior.
   */
  async execute(usuarioId: number, data: CreateAddressDto) {
    const address = await this.prisma.$transaction(async (tx) => {
      const total = await tx.address.count({
        where: {
          usuarioId,
        },
      });

      const principal = data.principal === true || total === 0;

      if (principal) {
        await tx.address.updateMany({
          where: {
            usuarioId,
            principal: true,
          },
          data: {
            principal: false,
          },
        });
      }

      return tx.address.create({
        data: {
          usuarioId,
          apelido: data.apelido ?? null,
          destinatario: data.destinatario,
          cpf: data.cpf ?? null,
          telefone: data.telefone ?? null,
          cep: data.cep,
          cepFormatado: formatCep(data.cep),
          endereco: data.endereco,
          numero: data.numero,
          complemento: data.complemento ?? null,
          bairro: data.bairro,
          cidade: data.cidade,
          estado: data.estado,
          ...(data.pais && { pais: data.pais }),
          principal,
        },
      });
    });

    return AddressMapper.toResponse(address);
  }
}
