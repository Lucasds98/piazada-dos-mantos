import { BadRequestException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { randomBytes, createHash } from 'crypto';
import { MailService } from '../mail/mail.service';

import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}

  async register(dto: RegisterDto) {
    const usuarioExistente = await this.usersService.findByEmail(dto.email);

    if (usuarioExistente) {
      throw new BadRequestException('E-mail já cadastrado.');
    }

    const senhaHash = await bcrypt.hash(dto.senha, 10);

    const usuario = await this.usersService.create({
      nome: dto.nome,
      email: dto.email,
      senha: senhaHash,
    });

    const { senha, ...resultado } = usuario;

    return resultado;
  }

  async login(email: string, senha: string) {
    const usuario = await this.usersService.findByEmail(email);

    if (!usuario) {
      throw new BadRequestException('E-mail ou senha inválidos.');
    }

    const senhaCorreta = await bcrypt.compare(senha, usuario.senha!);

    if (!senhaCorreta) {
      throw new BadRequestException('E-mail ou senha inválidos.');
    }

    const payload = {
      sub: usuario.id,
      email: usuario.email,
      perfil: usuario.perfil,
    };

    const access_token = await this.jwtService.signAsync(payload);

    const { senha: _, ...usuarioSemSenha } = usuario;

    return {
      access_token,
      usuario: usuarioSemSenha,
    };
  }

  async forgotPassword(email: string) {
    const usuario = await this.usersService.findByEmail(email);

    /**
     * Nunca informar se o e-mail existe.
     */
    if (!usuario) {
      return {
        message:
          'Se o e-mail existir em nossa base, enviaremos as instruções para recuperação de senha.',
      };
    }

    const token = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256').update(token).digest('hex');

    const expires = new Date(Date.now() + 30 * 60 * 1000);

    await this.usersService.updateResetPasswordToken(
      usuario.id,
      tokenHash,
      expires,
    );

    await this.mailService.sendResetPasswordEmail(
      usuario.email,
      usuario.nome,
      token,
    );

    return {
      message:
        'Se o e-mail existir em nossa base, enviaremos as instruções para recuperação de senha.',
    };
  }

  async resetPassword(token: string, password: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const usuario = await this.usersService.findByResetPasswordToken(tokenHash);

    if (!usuario) {
      throw new BadRequestException('Token de recuperação inválido.');
    }

    if (
      !usuario.resetPasswordExpires ||
      usuario.resetPasswordExpires < new Date()
    ) {
      throw new BadRequestException('Token de recuperação expirado.');
    }

    const senhaHash = await bcrypt.hash(password, 10);

    await this.usersService.updatePassword(usuario.id, senhaHash);

    return {
      message: 'Senha alterada com sucesso.',
    };
  }
}
