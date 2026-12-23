import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { AuthTokenService } from './auth-token.service';

describe('AuthService', () => {
  const usersService = {
    create: jest.fn(),
    findByEmail: jest.fn(),
    findByResetPasswordToken: jest.fn(),
    registerLogin: jest.fn(),
    incrementTokenVersion: jest.fn(),
    updatePassword: jest.fn(),
    updateResetPasswordToken: jest.fn(),
  };
  const authTokenService = { sign: jest.fn() };
  const mailService = { sendResetPasswordEmail: jest.fn() };

  const service = new AuthService(
    usersService as unknown as UsersService,
    authTokenService as unknown as AuthTokenService,
    mailService as unknown as MailService,
  );

  let hash: string;

  const usuario = (extra: object = {}) => ({
    id: 10,
    nome: 'Cliente',
    email: 'cliente@teste.local',
    senha: hash,
    perfil: 'CUSTOMER',
    ativo: true,
    tokenVersion: 4,
    resetPasswordToken: null,
    resetPasswordExpires: null,
    ...extra,
  });

  beforeAll(async () => {
    hash = await bcrypt.hash('Senha@123', 4);
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // Nunca podem sair em resposta pública
  const CAMPOS_PRIVADOS = [
    'senha',
    'tokenVersion',
    'resetPasswordToken',
    'resetPasswordExpires',
  ];
  const recuperacaoPendente = {
    resetPasswordToken: 'hash-do-token-de-recuperacao',
    resetPasswordExpires: new Date('2030-01-01T00:00:00Z'),
  };

  describe('register', () => {
    it('devolve o usuário criado sem campos internos', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue(usuario(recuperacaoPendente));

      const resultado = await service.register({
        nome: 'Cliente',
        email: 'cliente@teste.local',
        senha: 'Senha@123',
      });

      expect(resultado).toMatchObject({ id: 10, email: 'cliente@teste.local' });
      for (const campo of CAMPOS_PRIVADOS) {
        expect(resultado).not.toHaveProperty(campo);
      }
    });
  });

  describe('login', () => {
    it('emite o token com a versão atual e registra o login', async () => {
      usersService.findByEmail.mockResolvedValue(usuario(recuperacaoPendente));
      authTokenService.sign.mockResolvedValue('jwt');

      const resultado = await service.login('cliente@teste.local', 'Senha@123');

      expect(authTokenService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ id: 10, tokenVersion: 4 }),
      );
      expect(usersService.registerLogin).toHaveBeenCalledWith(10);
      expect(resultado.access_token).toBe('jwt');
      expect(resultado.usuario).toMatchObject({ id: 10, nome: 'Cliente' });
      for (const campo of CAMPOS_PRIVADOS) {
        expect(resultado.usuario).not.toHaveProperty(campo);
      }
    });

    it.each([
      ['conta inativa (senha correta)', { ativo: false }, 'Senha@123'],
      ['senha errada', {}, 'Errada@123'],
    ])(
      '%s → "E-mail ou senha inválidos." sem token nem registro',
      async (_, extra, senha) => {
        usersService.findByEmail.mockResolvedValue(usuario(extra));

        await expect(
          service.login('cliente@teste.local', senha),
        ).rejects.toThrow(
          new BadRequestException('E-mail ou senha inválidos.'),
        );
        expect(authTokenService.sign).not.toHaveBeenCalled();
        expect(usersService.registerLogin).not.toHaveBeenCalled();
      },
    );
  });

  describe('forgotPassword', () => {
    it('conta inativa: resposta neutra, sem token e sem e-mail', async () => {
      usersService.findByEmail.mockResolvedValue(usuario({ ativo: false }));

      const inativo = await service.forgotPassword('cliente@teste.local');

      usersService.findByEmail.mockResolvedValue(null);
      const inexistente = await service.forgotPassword('ninguem@teste.local');

      expect(inativo).toEqual(inexistente);
      expect(usersService.updateResetPasswordToken).not.toHaveBeenCalled();
      expect(mailService.sendResetPasswordEmail).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('conta inativa → token inválido, sem trocar a senha', async () => {
      usersService.findByResetPasswordToken.mockResolvedValue(
        usuario({
          ativo: false,
          resetPasswordExpires: new Date(Date.now() + 60_000),
        }),
      );

      await expect(
        service.resetPassword('token', 'NovaSenha#2026'),
      ).rejects.toThrow(
        new BadRequestException('Token de recuperação inválido.'),
      );
      expect(usersService.updatePassword).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('incrementa a versão das sessões do usuário', async () => {
      await expect(service.logout(10)).resolves.toEqual({
        message: 'Sessão encerrada.',
      });
      expect(usersService.incrementTokenVersion).toHaveBeenCalledWith(10);
    });
  });
});
