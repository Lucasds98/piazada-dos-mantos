import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Leitura de Setting por chave (frete e cálculo de preço). A gravação é
 * feita somente por PATCH /admin/settings (chaves e valores validados).
 */
@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByKey(chave: string) {
    const setting = await this.prisma.setting.findUnique({
      where: {
        chave,
      },
    });

    if (!setting) {
      throw new NotFoundException(`Configuração "${chave}" não encontrada.`);
    }

    return setting;
  }
}
