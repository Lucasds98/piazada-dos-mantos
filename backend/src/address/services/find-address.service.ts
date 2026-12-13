import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { AddressMapper } from '../address.mapper';

@Injectable()
export class FindAddressService {
  constructor(private readonly prisma: PrismaService) {}

  /** Endereços do usuário: o principal primeiro, depois por cadastro. */
  async findAll(usuarioId: number) {
    const addresses = await this.prisma.address.findMany({
      where: {
        usuarioId,
      },
      orderBy: [{ principal: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return AddressMapper.toList(addresses);
  }

  async findOne(usuarioId: number, id: number) {
    return AddressMapper.toResponse(await this.findOwned(usuarioId, id));
  }

  /** Endereço somente se pertencer ao usuário (senão 404). */
  async findOwned(usuarioId: number, id: number) {
    const address = await this.prisma.address.findFirst({
      where: {
        id,
        usuarioId,
      },
    });

    if (!address) {
      throw new NotFoundException('Endereço não encontrado.');
    }

    return address;
  }
}
