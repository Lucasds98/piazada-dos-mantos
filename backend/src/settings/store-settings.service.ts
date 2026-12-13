import { Injectable } from '@nestjs/common';
import { SettingsService } from './settings.service';

@Injectable()
export class StoreSettingsService {
  constructor(private readonly settingsService: SettingsService) {}

  async getPersonalizationPrice(): Promise<number> {
    const setting = await this.settingsService.findByKey(
      'PERSONALIZACAO_PRECO',
    );

    return Number(setting.valor);
  }

  async getSpecialSizePrice(): Promise<number> {
    const setting = await this.settingsService.findByKey(
      'TAMANHO_ESPECIAL_PRECO',
    );

    return Number(setting.valor);
  }
}
