import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { SizeController } from './size.controller';
import { CreateSizeService } from './services/create-size.service';
import { DeleteSizeService } from './services/delete-size.service';
import { FindSizeService } from './services/find-size.service';
import { UpdateSizeService } from './services/update-size.service';

@Module({
  controllers: [SizeController],
  providers: [
    PrismaService,
    CreateSizeService,
    FindSizeService,
    UpdateSizeService,
    DeleteSizeService,
  ],
  exports: [
    CreateSizeService,
    FindSizeService,
    UpdateSizeService,
    DeleteSizeService,
  ],
})
export class SizeModule {}
