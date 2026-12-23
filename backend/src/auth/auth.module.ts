import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthTokenModule } from './auth-token.module';
import { JwtStrategy } from './jwt.strategy';

import { UsersModule } from '../users/users.module';
import { MailModule } from '../mail/mail.module';

@Module({
  // JwtModule (segredo e validade) agora vem do AuthTokenModule
  imports: [UsersModule, MailModule, PassportModule, AuthTokenModule],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthTokenModule, PassportModule],
})
export class AuthModule {}
