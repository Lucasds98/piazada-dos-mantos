/**
 * Ambiente de execução. "Produção" vale para NODE_ENV=production e para
 * qualquer serviço da Render (que sempre define RENDER), inclusive staging:
 * fora da máquina de desenvolvimento, nada de padrões permissivos.
 */
export function isProductionEnv(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    (env.NODE_ENV ?? '').trim().toLowerCase() === 'production' ||
    Boolean((env.RENDER ?? '').trim())
  );
}
