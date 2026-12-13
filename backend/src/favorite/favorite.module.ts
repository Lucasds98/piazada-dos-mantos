import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { FavoriteController } from './favorite.controller';
import { CreateFavoriteService } from './services/create-favorite.service';
import { DeleteFavoriteService } from './services/delete-favorite.service';
import { FindFavoriteService } from './services/find-favorite.service';

@Module({
  controllers: [FavoriteController],
  providers: [
    PrismaService,
    FindFavoriteService,
    CreateFavoriteService,
    DeleteFavoriteService,
  ],
})
export class FavoriteModule {}
