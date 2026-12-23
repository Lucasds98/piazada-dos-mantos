import { StartupConfigError, assertStartupConfig } from './startup-config';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';
const BANCO = 'postgresql://usuario-teste@127.0.0.1:1/teste';

const producao = (extra: Record<string, string | undefined> = {}) => ({
  NODE_ENV: 'production',
  JWT_SECRET: SEGREDO,
  DATABASE_URL: BANCO,
  BACKEND_CORS_ORIGINS: 'https://loja.exemplo.com.br',
  ...extra,
});

describe('assertStartupConfig', () => {
  it('desenvolvimento completo: inicia (CORS com o padrão de localhost)', () => {
    expect(() =>
      assertStartupConfig({ JWT_SECRET: 'curto', DATABASE_URL: BANCO }),
    ).not.toThrow();
  });

  it('produção completa: inicia', () => {
    expect(() => assertStartupConfig(producao())).not.toThrow();
  });

  it('produção sem JWT_SECRET: falha com mensagem clara', () => {
    expect(() =>
      assertStartupConfig(producao({ JWT_SECRET: undefined })),
    ).toThrow(/a API não foi iniciada:\n- JWT_SECRET não definida\./);
    expect(() => assertStartupConfig(producao({ JWT_SECRET: '   ' }))).toThrow(
      /JWT_SECRET não definida/,
    );
  });

  it('desenvolvimento sem JWT_SECRET: também falha', () => {
    expect(() => assertStartupConfig({ DATABASE_URL: BANCO })).toThrow(
      /JWT_SECRET não definida/,
    );
  });

  it('produção com JWT_SECRET curta: falha sem mostrar o valor', () => {
    const curta = 'abc123-curta';

    try {
      assertStartupConfig(producao({ JWT_SECRET: curta }));
      throw new Error('deveria ter falhado');
    } catch (error) {
      expect((error as Error).message).toMatch(/JWT_SECRET curta demais/);
      expect((error as Error).message).not.toContain(curta);
    }
  });

  it('lista todos os problemas de uma vez, só com nomes de variáveis', () => {
    try {
      assertStartupConfig({ NODE_ENV: 'production' });
      throw new Error('deveria ter falhado');
    } catch (error) {
      const mensagem = (error as Error).message;

      // main.ts mostra só a mensagem deste tipo de erro (sem stack)
      expect(error).toBeInstanceOf(StartupConfigError);
      expect(mensagem).toMatch(/JWT_SECRET não definida/);
      expect(mensagem).toMatch(/DATABASE_URL não definida/);
      expect(mensagem).toMatch(/BACKEND_CORS_ORIGINS é obrigatória/);
    }
  });

  it('nunca inclui valores de segredos na mensagem', () => {
    try {
      assertStartupConfig(
        producao({ BACKEND_CORS_ORIGINS: 'http://localhost:3000' }),
      );
      throw new Error('deveria ter falhado');
    } catch (error) {
      const mensagem = (error as Error).message;

      expect(mensagem).toMatch(/só origens https/);
      expect(mensagem).not.toContain(SEGREDO);
      expect(mensagem).not.toContain(BANCO);
    }
  });
});
