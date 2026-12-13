import { Module } from '@nestjs/common';

import { CartModule } from '../cart/cart.module';
import { SettingsModule } from '../settings/settings.module';

import { CEP_LOCATION_RESOLVER } from './cep-location.resolver';
import { AwesomeApiCepLocationResolver } from './providers/awesome-api-cep.resolver';
import { CachedCepLocationResolver } from './providers/cached-cep-location.resolver';
import { CalculateShippingService } from './services/calculate-shipping.service';
import { QuoteShippingService } from './services/quote-shipping.service';
import { ShippingSettingsService } from './services/shipping-settings.service';
import { ShippingController } from './shipping.controller';

// Variável de ambiente numérica opcional (inválida → padrão do provedor)
const positiveInt = (value?: string) => {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : undefined;
};

@Module({
  // Carrinho (revalidação/preço) e Setting (configuração do frete)
  imports: [CartModule, SettingsModule],
  controllers: [ShippingController],
  providers: [
    ShippingSettingsService,
    CalculateShippingService,
    QuoteShippingService,
    // CEP → localização: AwesomeAPI com cache em memória (ver providers/)
    {
      provide: CEP_LOCATION_RESOLVER,
      useFactory: () =>
        new CachedCepLocationResolver(
          new AwesomeApiCepLocationResolver({
            baseUrl: process.env.CEP_PROVIDER_URL || undefined,
            timeoutMs: positiveInt(process.env.CEP_PROVIDER_TIMEOUT_MS),
          }),
          {
            ttlMs: positiveInt(process.env.CEP_CACHE_TTL_MS),
            maxEntries: positiveInt(process.env.CEP_CACHE_MAX_ENTRIES),
          },
        ),
    },
  ],
  // Fonte única do frete, usada também na criação do pedido.
  // O resolvedor de CEP valida o CEP de origem nas configurações do admin.
  exports: [CalculateShippingService, CEP_LOCATION_RESOLVER],
})
export class ShippingModule {}
