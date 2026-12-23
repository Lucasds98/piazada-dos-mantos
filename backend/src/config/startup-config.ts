import { resolveCorsOrigins } from './cors.config';
import { isProductionEnv } from './runtime-env';

/** Configuração obrigatória ausente ou inválida (mensagem sem valores). */
export class StartupConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StartupConfigError';
  }
}

/** Tamanho mínimo do JWT_SECRET em produção (HS256: 256 bits ou mais). */
export const JWT_SECRET_MIN_PRODUCAO = 32;

/**
 * Confere, antes de subir a API, a configuração sem a qual ela não funciona:
 * JWT_SECRET (assina e valida todo login), DATABASE_URL (Prisma) e, em
 * produção, BACKEND_CORS_ORIGINS. As demais integrações (SMTP, InfinitePay,
 * CEP) são opcionais e já se desligam sozinhas quando incompletas.
 *
 * Lança um único erro com todos os problemas. As mensagens citam apenas
 * nomes de variáveis, nunca valores.
 *
 * Em desenvolvimento o backend/.env chega ao process.env pelo
 * @prisma/client, já na importação do AppModule (antes de bootstrap()).
 * Na Render as variáveis vêm do painel.
 */
export function assertStartupConfig(
  env: Record<string, string | undefined> = process.env,
): void {
  const problemas: string[] = [];
  const producao = isProductionEnv(env);
  const jwtSecret = (env.JWT_SECRET ?? '').trim();

  if (!jwtSecret) {
    problemas.push('JWT_SECRET não definida.');
  } else if (producao && jwtSecret.length < JWT_SECRET_MIN_PRODUCAO) {
    problemas.push(
      `JWT_SECRET curta demais para produção (mínimo de ${JWT_SECRET_MIN_PRODUCAO} caracteres).`,
    );
  }

  if (!(env.DATABASE_URL ?? '').trim()) {
    problemas.push('DATABASE_URL não definida.');
  }

  try {
    resolveCorsOrigins(env);
  } catch (error) {
    problemas.push((error as Error).message);
  }

  if (problemas.length) {
    throw new StartupConfigError(
      `Configuração inválida; a API não foi iniciada:\n- ${problemas.join('\n- ')}`,
    );
  }
}
