import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { buildCorsOptions } from './config/cors.config';
import {
  StartupConfigError,
  assertStartupConfig,
} from './config/startup-config';

async function bootstrap() {
  // Falha cedo, com mensagem clara, se faltar configuração obrigatória
  assertStartupConfig(process.env);

  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Origens do frontend: BACKEND_CORS_ORIGINS (ver config/cors.config.ts)
  app.enableCors(buildCorsOptions(process.env));

  await app.listen(process.env.PORT ?? 3001);

  console.log(`🚀 API rodando em http://localhost:${process.env.PORT ?? 3001}`);
}

bootstrap().catch((error: unknown) => {
  // Configuração: só a mensagem (nomes de variáveis, sem valores nem stack)
  console.error(
    error instanceof StartupConfigError ? `❌ ${error.message}` : error,
  );
  process.exit(1);
});
