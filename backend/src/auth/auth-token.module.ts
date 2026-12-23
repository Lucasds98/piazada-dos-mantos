import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AuthTokenService } from './auth-token.service';

/**
 * Configuração do JWT e emissão de tokens, separadas do AuthModule para que o
 * UsersModule (troca de senha) também emita tokens sem dependência circular
 * (o AuthModule importa o UsersModule).
 */
@Module({
  imports: [
    // registerAsync: JWT_SECRET é lido na inicialização do módulo, não no
    // import do arquivo (não depende da ordem em que o .env é carregado)
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET!,
        signOptions: {
          expiresIn: '7d',
        },
      }),
    }),
  ],
  providers: [AuthTokenService],
  exports: [AuthTokenService, JwtModule],
})
export class AuthTokenModule {}
