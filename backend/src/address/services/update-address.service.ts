import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { AddressMapper } from '../address.mapper';
import { UpdateAddressDto } from '../dto/update-address.dto';
import { formatCep } from '../validators/address.validators';
import { FindAddressService } from './find-address.service';

// Campos obrigatórios no schema: podem ser alterados, mas não apagados
const REQUIRED_FIELDS = [
  'destinatario',
  'cep',
  'endereco',
  'numero',
  'bairro',
  'cidade',
  'estado',
] as const;

@Injectable()
export class UpdateAddressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly findAddressService: FindAddressService,
  ) {}

  async execute(usuarioId: number, id: number, data: UpdateAddressDto) {
    const address = await this.findAddressService.findOwned(usuarioId, id);

    const missing = REQUIRED_FIELDS.filter((field) => data[field] === null);

    if (missing.length) {
      throw new BadRequestException(
        `Os campos ${missing.join(', ')} são obrigatórios.`,
      );
    }

    // O principal só muda marcando outro endereço como principal
    if (data.principal === false && address.principal) {
      throw new ConflictException(
        'Para trocar o endereço principal, marque outro endereço como principal.',
      );
    }

    const changes: Prisma.AddressUpdateInput = {
      ...(data.apelido !== undefined && { apelido: data.apelido }),
      ...(data.destinatario !== undefined && {
        destinatario: data.destinatario,
      }),
      ...(data.cpf !== undefined && { cpf: data.cpf }),
      ...(data.telefone !== undefined && { telefone: data.telefone }),
      ...(data.cep !== undefined && {
        cep: data.cep,
        cepFormatado: formatCep(data.cep),
      }),
      ...(data.endereco !== undefined && { endereco: data.endereco }),
      ...(data.numero !== undefined && { numero: data.numero }),
      ...(data.complemento !== undefined && {
        complemento: data.complemento,
      }),
      ...(data.bairro !== undefined && { bairro: data.bairro }),
      ...(data.cidade !== undefined && { cidade: data.cidade }),
      ...(data.estado !== undefined && { estado: data.estado }),
      // País vazio volta ao padrão do schema
      ...(data.pais !== undefined && { pais: data.pais ?? 'Brasil' }),
      ...(data.principal === true && { principal: true }),
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      if (data.principal === true && !address.principal) {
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

      return tx.address.update({
        where: {
          id: address.id,
        },
        data: changes,
      });
    });

    return AddressMapper.toResponse(updated);
  }
}
