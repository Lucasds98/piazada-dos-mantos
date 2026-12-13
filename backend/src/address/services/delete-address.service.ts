import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { FindAddressService } from './find-address.service';

@Injectable()
export class DeleteAddressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly findAddressService: FindAddressService,
  ) {}

  /**
   * Exclui um endereço do usuário. Se era o principal, o endereço mais
   * antigo restante passa a ser o principal. Pedidos guardam uma cópia do
   * endereço, então não dependem do registro excluído.
   */
  async execute(usuarioId: number, id: number) {
    const address = await this.findAddressService.findOwned(usuarioId, id);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.address.delete({
          where: {
            id: address.id,
          },
        });

        if (address.principal) {
          const next = await tx.address.findFirst({
            where: {
              usuarioId,
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          });

          if (next) {
            await tx.address.update({
              where: {
                id: next.id,
              },
              data: {
                principal: true,
              },
            });
          }
        }
      });
    } catch (error) {
      // Vínculo com pedido ainda bloqueado pelo banco (FK RESTRICT)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Este endereço está vinculado a pedidos e não pode ser excluído.',
        );
      }

      throw error;
    }

    return {
      success: true,
      message: 'Endereço removido com sucesso.',
    };
  }
}
