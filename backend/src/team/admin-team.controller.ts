import { Controller, Get, Query, UseGuards } from '@nestjs/common';

import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { ListAdminTeamsQueryDto } from './dto/list-admin-teams-query.dto';
import { TeamService } from './team.service';

/**
 * Listagem de times do painel (paginada e filtrada no banco). O GET /teams
 * público continua igual: loja, menu e formulário de produto dependem dele.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/teams')
export class AdminTeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get()
  findAll(@Query() query: ListAdminTeamsQueryDto) {
    return this.teamService.findAdminPage(query);
  }
}
