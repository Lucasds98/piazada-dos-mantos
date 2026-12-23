import { R2_ENV_VARS, invalidR2Config, loadR2Config } from './storage.config';

describe('storage.config (Cloudflare R2)', () => {
  const valida = {
    R2_ACCOUNT_ID: 'abc123def456abc123def456abc123de',
    R2_ACCESS_KEY_ID: 'chave-de-acesso-teste',
    R2_SECRET_ACCESS_KEY: 'segredo-super-secreto-teste',
    R2_BUCKET_NAME: 'piazada-imagens',
    R2_PUBLIC_URL: 'https://img.exemplo.com/',
  };

  it('com as cinco variáveis válidas, monta a configuração', () => {
    expect(invalidR2Config(valida)).toEqual([]);

    expect(loadR2Config(valida)).toEqual({
      accountId: valida.R2_ACCOUNT_ID,
      accessKeyId: valida.R2_ACCESS_KEY_ID,
      secretAccessKey: valida.R2_SECRET_ACCESS_KEY,
      bucket: 'piazada-imagens',
      // Barra final removida: vira prefixo das URLs
      publicUrl: 'https://img.exemplo.com',
      endpoint: `https://${valida.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    });
  });

  it('sem nenhuma variável: não configurado e lista as cinco', () => {
    expect(loadR2Config({})).toBeNull();
    expect(invalidR2Config({})).toEqual([...R2_ENV_VARS]);
  });

  it.each(R2_ENV_VARS.map((nome) => [nome]))(
    'faltando %s: não configurado',
    (nome) => {
      const env = { ...valida, [nome]: '   ' };

      expect(loadR2Config(env)).toBeNull();
      expect(invalidR2Config(env)).toEqual([nome]);
    },
  );

  it.each([
    ['http (não https)', 'http://img.exemplo.com'],
    ['com query', 'https://img.exemplo.com/?token=1'],
    ['com credenciais', 'https://user:senha@img.exemplo.com'],
    ['inválida', 'img.exemplo.com'],
  ])('R2_PUBLIC_URL %s é recusada', (_caso, url) => {
    expect(invalidR2Config({ ...valida, R2_PUBLIC_URL: url })).toEqual([
      'R2_PUBLIC_URL',
    ]);
  });

  it('recusa nome de bucket e ID de conta inválidos', () => {
    expect(
      invalidR2Config({
        ...valida,
        R2_BUCKET_NAME: 'Bucket_Invalido',
        R2_ACCOUNT_ID: 'conta.com/../x',
      }),
    ).toEqual(['R2_ACCOUNT_ID', 'R2_BUCKET_NAME']);
  });

  it('os problemas citam só nomes de variáveis, nunca valores', () => {
    const env = { ...valida, R2_PUBLIC_URL: 'http://segredo-na-url' };
    const texto = invalidR2Config(env).join(' ');

    for (const valor of Object.values(env)) {
      expect(texto).not.toContain(valor);
    }
  });
});
