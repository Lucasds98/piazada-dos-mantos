import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: jest.fn() })),
}));

// Valores fictícios: só para conferir que nunca aparecem em log
const SMTP = {
  SMTP_HOST: 'smtp.teste.local',
  SMTP_PORT: '465',
  SMTP_SECURE: 'true',
  SMTP_USER: 'usuario-smtp-teste',
  SMTP_PASS: 'senha-smtp-super-secreta',
};

describe('MailService', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    Object.assign(process.env, SMTP);
    jest.mocked(nodemailer.createTransport).mockClear();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('não registra credenciais SMTP em nenhum log ao ser criado', () => {
    const spies = [
      jest.spyOn(console, 'log').mockImplementation(() => {}),
      jest.spyOn(console, 'info').mockImplementation(() => {}),
      jest.spyOn(console, 'debug').mockImplementation(() => {}),
      jest.spyOn(console, 'warn').mockImplementation(() => {}),
      jest.spyOn(console, 'error').mockImplementation(() => {}),
      jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {}),
      jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => {}),
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {}),
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {}),
      jest.spyOn(Logger, 'log').mockImplementation(() => {}),
    ];

    new MailService();

    const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));

    expect(logged).not.toContain(SMTP.SMTP_PASS);
    expect(logged).not.toContain(SMTP.SMTP_USER);
    expect(spies.every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it('continua configurando o transporte SMTP com as mesmas opções', () => {
    new MailService();

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: SMTP.SMTP_HOST,
      port: 465,
      secure: true,
      auth: {
        user: SMTP.SMTP_USER,
        pass: SMTP.SMTP_PASS,
      },
    });
  });
});
