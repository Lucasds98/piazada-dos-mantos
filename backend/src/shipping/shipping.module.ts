import { Module } from '@nestjs/common';

import { AddressModule } from '../address/address.module';
import { CartModule } from '../cart/cart.module';
import { SettingsModule } from '../settings/settings.module';

import { CEP_LOCATION_RESOLVER } from './cep-location.resolver';
import { AwesomeApiCepLocationResolver } from './providers/awesome-api-cep.resolver';
import { CachedCepLocationResolver } from './providers/cached-cep-location.resolver';
import { GoogleRoutesDistanceResolver } from './providers/google-routes-distance.resolver';
import { ROUTE_DISTANCE_RESOLVER } from './route-distance.resolver';
import { CalculateShippingService } from './services/calculate-shipping.service';
import { QuoteShippingService } from './services/quote-shipping.service';
import { ShippingDailyQuota } from './services/shipping-daily-quota.service';
import { ShippingRateLimiter } from './services/shipping-rate-limiter.service';
import { ShippingSettingsService } from './services/shipping-settings.service';
import { ShippingController } from './shipping.controller';

// Variável de ambiente numérica opcional (inválida → padrão do provedor)
const positiveInt = (value?: string) => {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : undefined;
};

@Module({
  // Endereço de entrega, carrinho (revalidação/preço) e Setting (configuração)
  imports: [AddressModule, CartModule, SettingsModule],
  controllers: [ShippingController],
  providers: [
    ShippingSettingsService,
    ShippingRateLimiter,
    ShippingDailyQuota,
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
    // Rota de motocicleta: Google Routes. Sem a chave ou sem reserva na cota
    // diária da loja não há chamada
    {
      provide: ROUTE_DISTANCE_RESOLVER,
      inject: [ShippingDailyQuota],
      useFactory: (quota: ShippingDailyQuota) =>
        new GoogleRoutesDistanceResolver(
          {
            apiKey: process.env.GOOGLE_ROUTES_API_KEY,
            timeoutMs: positiveInt(process.env.GOOGLE_ROUTES_TIMEOUT_MS),
          },
          (consulta) => quota.reservar(consulta),
        ),
    },
  ],
  // Fonte única do frete, usada também na criação do pedido.
  // O resolvedor de CEP valida o CEP de origem nas configurações do admin.
  exports: [CalculateShippingService, CEP_LOCATION_RESOLVER],
})
export class ShippingModule {}
