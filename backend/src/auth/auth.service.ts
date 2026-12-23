import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { randomBytes, createHash } from 'crypto';
import { MailService } from '../mail/mail.service';

import { UsersService } from '../users/users.service';
import { AuthTokenService } from './auth-token.service';
import { toUsuarioPublico } from './usuario-publico';
import { RegisterDto } from './dto/register.dto';

const CREDENCIAIS_INVALIDAS = 'E-mail ou senha inválidos.';

const MENSAGEM_RECUPERACAO =
  'Se o e-mail existir em nossa base, enviaremos as instruções para recuperação de senha.';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly authTokenService: AuthTokenService,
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

    return toUsuarioPublico(usuario);
  }

  async login(email: string, senha: string) {
    const usuario = await this.usersService.findByEmail(email);

    if (!usuario) {
      throw new BadRequestException(CREDENCIAIS_INVALIDAS);
    }

    const senhaCorreta = await bcrypt.compare(senha, usuario.senha!);

    // Conta inativa: mesma resposta de credenciais inválidas (não revela o
    // status da conta)
    if (!senhaCorreta || !usuario.ativo) {
      throw new BadRequestException(CREDENCIAIS_INVALIDAS);
    }

    await this.usersService.registerLogin(usuario.id);

    const access_token = await this.authTokenService.sign(usuario);

    return {
      access_token,
      usuario: toUsuarioPublico(usuario),
    };
  }

  async forgotPassword(email: string) {
    const usuario = await this.usersService.findByEmail(email);

    /**
     * Nunca informar se o e-mail existe nem se a conta está ativa: conta
     * inativa recebe a mesma resposta, sem token e sem e-mail.
     */
    if (!usuario || !usuario.ativo) {
      return {
        message: MENSAGEM_RECUPERACAO,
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
      message: MENSAGEM_RECUPERACAO,
    };
  }

  async resetPassword(token: string, password: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const usuario = await this.usersService.findByResetPasswordToken(tokenHash);

    // Conta desativada depois do pedido: o token deixa de valer
    if (!usuario || !usuario.ativo) {
      throw new BadRequestException('Token de recuperação inválido.');
    }

    if (
      !usuario.resetPasswordExpires ||
      usuario.resetPasswordExpires < new Date()
    ) {
      throw new BadRequestException('Token de recuperação expirado.');
    }

    const senhaHash = await bcrypt.hash(password, 10);

    // Também encerra todas as sessões abertas (tokenVersion)
    await this.usersService.updatePassword(usuario.id, senhaHash);

    return {
      message: 'Senha alterada com sucesso.',
    };
  }

  /** Logout: invalida todos os JWTs do usuário (todas as sessões). */
  async logout(usuarioId: number) {
    await this.usersService.incrementTokenVersion(usuarioId);

    return {
      message: 'Sessão encerrada.',
    };
  }
}
