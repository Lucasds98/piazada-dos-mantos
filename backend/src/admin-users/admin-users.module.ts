import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { AdminUsersController } from './admin-users.controller';
import { FindAdminUserService } from './services/find-admin-user.service';
import { FindAdminUsersService } from './services/find-admin-users.service';
import { UpdateAdminUserService } from './services/update-admin-user.service';

@Module({
  controllers: [AdminUsersController],
  providers: [
    PrismaService,
    FindAdminUsersService,
    FindAdminUserService,
    UpdateAdminUserService,
  ],
})
export class AdminUsersModule {}
