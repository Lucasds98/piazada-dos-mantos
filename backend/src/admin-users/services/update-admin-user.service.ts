import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdateAdminUserDto } from '../dto/update-admin-user.dto';

import { FindAdminUserService } from './find-admin-user.service';

/**
 * ADMIN edita nome, telefone e CPF de um usuário. Somente estes campos são
 * gravados (perfil, e-mail, senha e situação ficam fora por construção).
 *
 * Concorrência: grava apenas se `updatedAt` ainda for o que o admin abriu;
 * caso contrário responde 409 CONFLITO_EDICAO sem alterar nada.
 */
@Injectable()
export class UpdateAdminUserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly findAdminUserService: FindAdminUserService,
  ) {}

  async execute(id: number, dto: UpdateAdminUserDto) {
    const data: Prisma.UsuarioUpdateManyMutationInput = {};

    if (dto.nome !== undefined) data.nome = dto.nome;
    if (dto.telefone !== undefined) data.telefone = dto.telefone;
    if (dto.cpf !== undefined) data.cpf = dto.cpf;

    if (!Object.keys(data).length) {
      throw new BadRequestException('Nenhuma alteração informada.');
    }

    // Condição e escrita na mesma instrução (sem janela entre ler e gravar)
    const { count } = await this.prisma.usuario.updateMany({
      where: {
        id,
        updatedAt: new Date(dto.updatedAt),
      },
      data,
    });

    if (!count) {
      const existe = await this.prisma.usuario.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existe) {
        throw new NotFoundException('Usuário não encontrado.');
      }

      throw new ConflictException({
        statusCode: 409,
        code: 'CONFLITO_EDICAO',
        message:
          'Os dados deste usuário foram alterados depois que você abriu a página. Recarregue para ver a versão atual antes de editar.',
      });
    }

    return this.findAdminUserService.execute(id);
  }
}
