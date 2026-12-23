import { NotFoundException } from '@nestjs/common';

import { AuthTokenService } from '../auth/auth-token.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService (Minha Conta)', () => {
  const prisma = {
    usuario: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $executeRaw: jest.fn(),
  };
  const authTokenService = { sign: jest.fn() };

  const service = new UsersService(
    prisma as unknown as PrismaService,
    authTokenService as unknown as AuthTokenService,
  );

  // SQL de uma chamada a $executeRaw (template), com os valores no lugar de ?
  const sqlDe = (chamada: unknown[]) => ({
    texto: (chamada[0] as string[]).join('?').replace(/\s+/g, ' ').trim(),
    valores: chamada.slice(1),
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('getProfile seleciona somente campos seguros', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ id: 10 });

    await service.getProfile(10);

    const [[{ select }]] = prisma.usuario.findUnique.mock.calls as [
      [{ select: Record<string, boolean> }],
    ];
    expect(Object.keys(select).sort()).toEqual(
      [
        'cpf',
        'createdAt',
        'email',
        'id',
        'nome',
        'perfil',
        'provider',
        'telefone',
      ].sort(),
    );
  });

  it('getProfile de usuário inexistente → 404', async () => {
    prisma.usuario.findUnique.mockResolvedValue(null);

    await expect(service.getProfile(99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updateProfile envia somente os campos informados, sempre no próprio id', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ id: 10 });
    prisma.usuario.update.mockResolvedValue({ id: 10 });

    await service.updateProfile(10, { telefone: '41999998888' });

    expect(prisma.usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: { telefone: '41999998888' },
      }),
    );
  });

  it('changePassword de usuário inexistente → 404 (sem gravar)', async () => {
    prisma.usuario.findUnique.mockResolvedValue(null);

    await expect(
      service.changePassword(99, {
        senhaAtual: 'Senha@123',
        novaSenha: 'Nova#Senha1',
        confirmacaoSenha: 'Nova#Senha1',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('updatePassword incrementa tokenVersion (encerra as sessões) e descarta o reset', async () => {
    prisma.usuario.update.mockResolvedValue({ id: 10 });

    await service.updatePassword(10, 'hash');

    expect(prisma.usuario.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: {
        senha: 'hash',
        resetPasswordToken: null,
        resetPasswordExpires: null,
        tokenVersion: { increment: 1 },
      },
    });
  });

  it('incrementTokenVersion usa SQL parametrizado (não altera updatedAt)', async () => {
    await service.incrementTokenVersion(10);

    expect(prisma.usuario.update).not.toHaveBeenCalled();
    expect(sqlDe(prisma.$executeRaw.mock.calls[0] as unknown[])).toEqual({
      texto:
        'UPDATE "usuarios" SET "tokenVersion" = "tokenVersion" + 1 WHERE "id" = ?',
      valores: [10],
    });
  });

  it('registerLogin grava ultimoLogin em UTC por SQL parametrizado (não altera updatedAt)', async () => {
    await service.registerLogin(10);

    expect(prisma.usuario.update).not.toHaveBeenCalled();
    expect(sqlDe(prisma.$executeRaw.mock.calls[0] as unknown[])).toEqual({
      texto:
        'UPDATE "usuarios" SET "ultimoLogin" = (now() AT TIME ZONE \'UTC\') WHERE "id" = ?',
      valores: [10],
    });
  });
});
