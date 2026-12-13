import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';

import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { UpdateAdminSettingsDto } from './dto/update-admin-settings.dto';
import { FindAdminSettingsService } from './services/find-admin-settings.service';
import { UpdateAdminSettingsService } from './services/update-admin-settings.service';

/**
 * Configurações comerciais da loja (somente ADMIN: sem token → 401,
 * CUSTOMER → 403). Lê e grava as chaves de Setting já usadas pelo frete e
 * pelo cálculo de preço; não cria nem altera outras chaves.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(
    private readonly findAdminSettingsService: FindAdminSettingsService,
    private readonly updateAdminSettingsService: UpdateAdminSettingsService,
  ) {}

  @Get()
  find() {
    return this.findAdminSettingsService.execute();
  }

  @Patch()
  update(@Body() data: UpdateAdminSettingsDto) {
    return this.updateAdminSettingsService.execute(data);
  }
}
