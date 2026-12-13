import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService } from './users.service';

type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/**
 * Minha Conta: sempre o usuário do token (req.user). Nenhuma rota recebe id
 * de usuário — um cliente só consulta e altera os próprios dados.
 */
@UseGuards(JwtAuthGuard)
@Controller('users/me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  getProfile(@Req() req: AuthenticatedRequest) {
    return this.usersService.getProfile(req.user.id);
  }

  @Patch()
  updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body() data: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(req.user.id, data);
  }

  @Patch('senha')
  changePassword(
    @Req() req: AuthenticatedRequest,
    @Body() data: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(req.user.id, data);
  }
}
