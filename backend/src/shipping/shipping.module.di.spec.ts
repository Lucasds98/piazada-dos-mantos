import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';

import {
  ROUTE_DISTANCE_RESOLVER,
  RouteDistanceResolver,
} from './route-distance.resolver';
import { CalculateShippingService } from './services/calculate-shipping.service';
import { QuoteShippingService } from './services/quote-shipping.service';
import { ShippingModule } from './shipping.module';

/** O módulo real resolve as dependências; sem chave, nada sai para o Google. */
describe('ShippingModule (injeção de dependências)', () => {
  const chave = process.env.GOOGLE_ROUTES_API_KEY;

  afterEach(() => {
    if (chave === undefined) delete process.env.GOOGLE_ROUTES_API_KEY;
    else process.env.GOOGLE_ROUTES_API_KEY = chave;

    jest.restoreAllMocks();
  });

  it('monta os services e, sem GOOGLE_ROUTES_API_KEY, responde 503 sem rede', async () => {
    delete process.env.GOOGLE_ROUTES_API_KEY;
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValue('rede');

    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, ShippingModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    expect(moduleRef.get(CalculateShippingService)).toBeDefined();
    expect(moduleRef.get(QuoteShippingService)).toBeDefined();

    const rota = moduleRef.get<RouteDistanceResolver>(ROUTE_DISTANCE_RESOLVER);

    await expect(
      rota.distanceMeters({ endereco: 'a' }, { endereco: 'b' }, 'cotacao'),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('com chave, o módulo real passa pela cota: banco fora do ar → nenhuma chamada', async () => {
    process.env.GOOGLE_ROUTES_API_KEY = 'ficticia';
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValue('rede');
    const $transaction = jest.fn().mockRejectedValue(new Error('banco'));

    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule, ShippingModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ $transaction })
      .compile();

    await expect(
      moduleRef
        .get<RouteDistanceResolver>(ROUTE_DISTANCE_RESOLVER)
        .distanceMeters({ endereco: 'a' }, { endereco: 'b' }, 'pedido'),
    ).rejects.toMatchObject({ status: 503 });
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
