import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { ShippingModule } from '../shipping/shipping.module';

import { AdminSettingsController } from './admin-settings.controller';
import { FindAdminSettingsService } from './services/find-admin-settings.service';
import { UpdateAdminSettingsService } from './services/update-admin-settings.service';

@Module({
  // ShippingModule: resolvedor de CEP (validação do CEP de origem)
  imports: [ShippingModule],
  controllers: [AdminSettingsController],
  providers: [
    PrismaService,
    FindAdminSettingsService,
    UpdateAdminSettingsService,
  ],
})
export class AdminSettingsModule {}
