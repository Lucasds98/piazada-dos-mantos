import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { StoreSettingsService } from './store-settings.service';

@Module({
  controllers: [SettingsController],
  providers: [PrismaService, SettingsService, StoreSettingsService],
  exports: [SettingsService, StoreSettingsService],
})
export class SettingsModule {}
