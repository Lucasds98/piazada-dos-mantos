import {
  Controller,
  Get,
  GoneException,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { ADMIN_SETTING_KEYS } from '../admin-settings/admin-settings.fields';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { SettingsService } from './settings.service';

const DESCONTINUADO = {
  statusCode: HttpStatus.GONE,
  code: 'ENDPOINT_DESCONTINUADO',
  message:
    'Este endpoint foi descontinuado. Use GET/PATCH /api/admin/settings, que valida as chaves e os valores.',
};

/**
 * Configurações (somente ADMIN). A loja pública não lê Setting: recebe os
 * valores já calculados (calculate-price e cotação de frete).
 *
 * - GET  /settings/:chave   → somente as chaves conhecidas (as demais: 404).
 * - POST/PATCH /settings    → descontinuados (410): aceitavam qualquer chave
 *   com texto livre. A edição validada é PATCH /admin/settings.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get(':chave')
  findByKey(@Param('chave') chave: string) {
    if (!(ADMIN_SETTING_KEYS as readonly string[]).includes(chave)) {
      throw new NotFoundException(`Configuração "${chave}" não encontrada.`);
    }

    return this.settingsService.findByKey(chave);
  }

  @Post()
  create(): never {
    throw new GoneException(DESCONTINUADO);
  }

  @Patch(':chave')
  update(): never {
    throw new GoneException(DESCONTINUADO);
  }
}
