import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { CreateFavoriteDto } from './dto/create-favorite.dto';
import { CreateFavoriteService } from './services/create-favorite.service';
import { DeleteFavoriteService } from './services/delete-favorite.service';
import { FindFavoriteService } from './services/find-favorite.service';

// request.user é o usuário carregado do banco pelo JwtStrategy
type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/**
 * Favoritos do usuário autenticado (CUSTOMER ou ADMIN).
 * O usuário vem sempre do token; nunca do body ou da URL.
 */
@UseGuards(JwtAuthGuard)
@Controller('favorites')
export class FavoriteController {
  constructor(
    private readonly findFavoriteService: FindFavoriteService,
    private readonly createFavoriteService: CreateFavoriteService,
    private readonly deleteFavoriteService: DeleteFavoriteService,
  ) {}

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.findFavoriteService.findAll(req.user.id);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() data: CreateFavoriteDto) {
    return this.createFavoriteService.execute(req.user.id, data);
  }

  @Delete(':productId')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('productId', ParseIntPipe) productId: number,
  ) {
    return this.deleteFavoriteService.execute(req.user.id, productId);
  }
}
