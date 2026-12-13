import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_SETTING_KEYS, toAdminSettings } from '../admin-settings.fields';

/** Configurações comerciais atuais (somente as chaves editáveis no admin). */
@Injectable()
export class FindAdminSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async execute() {
    const rows = await this.prisma.setting.findMany({
      where: {
        chave: { in: ADMIN_SETTING_KEYS },
      },
      select: {
        chave: true,
        valor: true,
        updatedAt: true,
      },
    });

    return toAdminSettings(rows);
  }
}
