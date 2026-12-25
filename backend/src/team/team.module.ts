import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module';

import { AdminTeamController } from './admin-team.controller';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';

@Module({
  imports: [PrismaModule],
  controllers: [TeamController, AdminTeamController],
  providers: [TeamService],
  exports: [TeamService],
})
export class TeamModule {}
