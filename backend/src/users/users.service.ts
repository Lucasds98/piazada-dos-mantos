import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Usuario } from '@prisma/client';

import { AuthTokenService } from '../auth/auth-token.service';

import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

/** Campos do perfil que podem ser devolvidos ao próprio usuário. */
const PROFILE_SELECT = {
  id: true,
  nome: true,
  email: true,
  telefone: true,
  cpf: true,
  perfil: true,
  provider: true,
  createdAt: true,
} satisfies Prisma.UsuarioSelect;

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private readonly authTokenService: AuthTokenService,
  ) {}

  async create(data: Prisma.UsuarioCreateInput): Promise<Usuario> {
    return this.prisma.usuario.create({
      data,
    });
  }

  async findAll(): Promise<Usuario[]> {
    return this.prisma.usuario.findMany();
  }

  async findById(id: number): Promise<Usuario | null> {
    return this.prisma.usuario.findUnique({
      where: {
        id,
      },
    });
  }

  async findByEmail(email: string): Promise<Usuario | null> {
    return this.prisma.usuario.findUnique({
      where: {
        email,
      },
    });
  }

  async updateResetPasswordToken(
    id: number,
    token: string,
    expires: Date,
  ): Promise<Usuario> {
    return this.prisma.usuario.update({
      where: {
        id,
      },
      data: {
        resetPasswordToken: token,
        resetPasswordExpires: expires,
      },
    });
  }

  async findByResetPasswordToken(token: string): Promise<Usuario | null> {
    return this.prisma.usuario.findFirst({
      where: {
        AND: [
          {
            resetPasswordToken: token,
          },
        ],
      },
    });
  }

  /**
   * Grava a nova senha, descarta o token de recuperação e incrementa
   * tokenVersion: todos os JWTs emitidos antes deixam de valer.
   */
  async updatePassword(id: number, senha: string): Promise<Usuario> {
    return this.prisma.usuario.update({
      where: {
        id,
      },
      data: {
        senha,
        resetPasswordToken: null,
        resetPasswordExpires: null,
        tokenVersion: { increment: 1 },
      },
    });
  }

  /*
   * As duas gravações abaixo usam SQL (parametrizado) para não alterar
   * updatedAt (@updatedAt), que o admin usa para detectar edição concorrente:
   * login e logout não são edições do cadastro.
   */

  /** Invalida todos os JWTs do usuário (logout de todas as sessões). */
  async incrementTokenVersion(id: number): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "usuarios" SET "tokenVersion" = "tokenVersion" + 1 WHERE "id" = ${id}
    `;
  }

  /** Registra o login bem-sucedido (UTC, como as demais datas do Prisma). */
  async registerLogin(id: number): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "usuarios" SET "ultimoLogin" = (now() AT TIME ZONE 'UTC') WHERE "id" = ${id}
    `;
  }

  /**
   * Perfil do próprio usuário (Minha Conta): somente campos seguros — nunca
   * senha (hash) nem token/expiração de recuperação de senha.
   */
  async getProfile(id: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: {
        id,
      },
      select: PROFILE_SELECT,
    });

    if (!usuario) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return usuario;
  }

  /**
   * Atualiza nome, telefone e CPF do próprio usuário. O id vem sempre do
   * token (nunca do corpo); e-mail e perfil não são alteráveis aqui.
   */
  async updateProfile(id: number, data: UpdateProfileDto) {
    await this.getProfile(id);

    return this.prisma.usuario.update({
      where: {
        id,
      },
      data: {
        ...(data.nome !== undefined && { nome: data.nome }),
        ...(data.telefone !== undefined && { telefone: data.telefone }),
        ...(data.cpf !== undefined && { cpf: data.cpf }),
      },
      select: PROFILE_SELECT,
    });
  }

  /**
   * Troca de senha com a senha atual. Erros são 400 (não 401: o frontend
   * encerra a sessão em qualquer 401). A nova senha é gravada como hash e os
   * tokens de recuperação pendentes são invalidados (updatePassword). As
   * demais sessões são encerradas (tokenVersion) e a atual continua com o
   * token novo devolvido em access_token.
   */
  async changePassword(id: number, data: ChangePasswordDto) {
    if (data.novaSenha !== data.confirmacaoSenha) {
      throw new BadRequestException(
        'A confirmação não confere com a nova senha.',
      );
    }

    const usuario = await this.findById(id);

    if (!usuario) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    // Conta sem senha local (ex.: login social)
    if (!usuario.senha) {
      throw new BadRequestException(
        'Esta conta não possui senha cadastrada. Use "Esqueci minha senha" para criar uma.',
      );
    }

    const senhaAtualCorreta = await bcrypt.compare(
      data.senhaAtual,
      usuario.senha,
    );

    if (!senhaAtualCorreta) {
      throw new BadRequestException('A senha atual está incorreta.');
    }

    if (await bcrypt.compare(data.novaSenha, usuario.senha)) {
      throw new BadRequestException(
        'A nova senha deve ser diferente da senha atual.',
      );
    }

    const senhaHash = await bcrypt.hash(data.novaSenha, 10);

    const atualizado = await this.updatePassword(id, senhaHash);

    return {
      message: 'Senha alterada com sucesso.',
      access_token: await this.authTokenService.sign(atualizado),
    };
  }
}
