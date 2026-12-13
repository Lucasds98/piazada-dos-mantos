import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { ListAdminUsersQueryDto } from './dto/list-admin-users-query.dto';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto';
import { FindAdminUserService } from './services/find-admin-user.service';
import { FindAdminUsersService } from './services/find-admin-users.service';
import { UpdateAdminUserService } from './services/update-admin-user.service';

/**
 * Gestão de usuários (somente ADMIN): sem token → 401; CUSTOMER → 403.
 * Não há troca de perfil, de senha, de e-mail, desativação nem exclusão.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly findAdminUsersService: FindAdminUsersService,
    private readonly findAdminUserService: FindAdminUserService,
    private readonly updateAdminUserService: UpdateAdminUserService,
  ) {}

  @Get()
  findAll(@Query() query: ListAdminUsersQueryDto) {
    return this.findAdminUsersService.execute(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.findAdminUserService.execute(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateAdminUserDto,
  ) {
    return this.updateAdminUserService.execute(id, data);
  }
}
