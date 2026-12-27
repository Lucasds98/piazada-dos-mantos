import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { PaymentMethod, ProductAvailability } from '@prisma/client';

import { GoogleRoutesDistanceResolver } from '../../shipping/providers/google-routes-distance.resolver';
import { CalculateShippingService } from '../../shipping/services/calculate-shipping.service';
import { QuoteShippingService } from '../../shipping/services/quote-shipping.service';
import { ShippingDailyQuota } from '../../shipping/services/shipping-daily-quota.service';
import { ShippingRateLimiter } from '../../shipping/services/shipping-rate-limiter.service';
import { ShippingSettingsService } from '../../shipping/services/shipping-settings.service';
import { CreateOrderService } from './create-order.service';

const SETTINGS: Record<string, string> = {
  FRETE_FAIXA_1_MAX_KM: '5',
  FRETE_FAIXA_1_VALOR: '10.00',
  FRETE_FAIXA_2_MAX_KM: '10',
  FRETE_FAIXA_2_VALOR: '20.00',
  FRETE_FAIXA_3_MAX_KM: '25',
  FRETE_FAIXA_3_VALOR: '30.00',
  FRETE_ORIGEM_CEP: '80000000',
  FRETE_ORIGEM_ENDERECO: 'Rua de Teste, 1, Curitiba/PR',
};
const USUARIO = { id: 7, email: 'cliente@teste.invalid' };
const CEP = '80010000';

/**
 * Consultas ao Google (pagas) por compra, com os services reais de cotação,
 * frete, limite e pedido. O fetch e o banco são simulados.
 */
function loja() {
  const estado = { quantidade: 1, livre: 5, abertos: 0, preco: 100 };
  // Contador da loja: a regra real está no SQL; aqui só a resposta do banco
  const contador = jest.fn(() =>
    Promise.resolve([{ reservado: true, pausa: false }]),
  );
  const quota = new ShippingDailyQuota({
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({ $executeRaw: () => Promise.resolve(0), $queryRaw: contador }),
  } as never);
  const fetchFn = jest.fn<Promise<Response>, [string, RequestInit?]>(() =>
    Promise.resolve(
      new Response(JSON.stringify({ routes: [{ distanceMeters: 4000 }] })),
    ),
  );
  // Onde o pedido seria gravado
  const $transaction = jest.fn(() =>
    Promise.reject(new ConflictException('gravação')),
  );
  const findCart = {
    execute: () =>
      Promise.resolve({
        id: 5,
        items: [
          {
            id: 1,
            productId: 10,
            variantId: 20,
            productSizeId: 30,
            modoVenda: ProductAvailability.PRONTA_ENTREGA,
            quantidade: estado.quantidade,
            valorUnitario: 100,
            updatedAt: new Date().toISOString(),
            product: { nome: 'Camisa' },
          },
        ],
      }),
  };
  const rules = {
    resolve: () =>
      Promise.resolve({
        price: { total: estado.preco },
        variant: { prazoDias: 30 },
        variantSize: { id: 30, aceitaEncomenda: false, size: { nome: 'M' } },
      }),
    totalOf: (valor: number, quantidade: number) => valor * quantidade,
  };
  const enderecos = {
    findOwned: (_usuario: number, id: number) =>
      Promise.resolve({
        id,
        cep: CEP,
        endereco: 'Rua XV de Novembro',
        numero: String(id),
        bairro: 'Centro',
        cidade: 'Curitiba',
        estado: 'PR',
      }),
  };
  const calculate = new CalculateShippingService(
    new ShippingSettingsService({
      findByKey: (chave: string) =>
        chave in SETTINGS
          ? Promise.resolve({ chave, valor: SETTINGS[chave] })
          : Promise.reject(new NotFoundException()),
    } as never),
    {
      locate: () =>
        Promise.resolve({
          latitude: -25.43,
          longitude: -49.27,
          cidade: 'Curitiba',
          uf: 'PR',
        }),
    },
    new GoogleRoutesDistanceResolver(
      {
        apiKey: 'ficticia',
        // Fixo: fora da pausa da virada do dia
        relogio: { data: () => Date.UTC(2026, 5, 10, 19), decorrido: () => 0 },
      },
      (consulta) => quota.reservar(consulta),
      fetchFn,
    ),
    new ShippingRateLimiter(),
  );
  const quote = new QuoteShippingService(
    findCart as never,
    rules as never,
    calculate,
    enderecos as never,
  );
  const order = new CreateOrderService(
    {
      $transaction,
      order: { count: () => Promise.resolve(estado.abertos) },
      stock: {
        findMany: () =>
          Promise.resolve([
            { variantSizeId: 30, quantidade: estado.livre, reservado: 0 },
          ]),
      },
    } as never,
    findCart as never,
    rules as never,
    enderecos as never,
    {} as never,
    calculate,
    { expireOverdueForUser: () => Promise.resolve() } as never,
  );

  return {
    estado,
    contador,
    fetchFn,
    $transaction,
    carrinho: () => quote.execute(USUARIO.id, CEP),
    checkout: (enderecoId = 1) => quote.execute(USUARIO.id, CEP, enderecoId),
    finalizar: (totalEsperado?: number) =>
      order
        .execute(USUARIO, {
          enderecoId: 1,
          metodoPagamento: PaymentMethod.PIX,
          totalEsperado,
        })
        .then(
          () => Promise.reject(new Error('a gravação é sempre recusada aqui')),
          (e: unknown) => e as ConflictException,
        ),
  };
}

describe('Consultas pagas de rota por compra', () => {
  it('carrinho: nenhuma, mesmo repetindo e mudando a quantidade', async () => {
    const { carrinho, estado, fetchFn } = loja();

    for (estado.quantidade = 1; estado.quantidade <= 15; estado.quantidade++) {
      await expect(carrinho()).resolves.toMatchObject({
        resultado: 'COBERTO',
        frete: null,
        total: null,
      });
    }

    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('compra normal: 2 (checkout e pedido), sempre TWO_WHEELER', async () => {
    const { carrinho, checkout, finalizar, fetchFn, $transaction } = loja();

    await carrinho();
    await expect(checkout()).resolves.toMatchObject({
      resultado: 'CALCULADO',
      frete: 10,
      total: 110,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await finalizar(110);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect($transaction).toHaveBeenCalledTimes(1);
    for (const [, init] of fetchFn.mock.calls) {
      expect(JSON.parse(init?.body as string)).toMatchObject({
        travelMode: 'TWO_WHEELER',
      });
    }
  });

  it.each([
    ['sem estoque', { livre: 0 }],
    ['limite de pedidos abertos', { abertos: 3 }],
  ])(
    'pedido recusado por %s: nenhuma, por mais que tente',
    async (_caso, extra) => {
      const { estado, finalizar, fetchFn, $transaction } = loja();
      Object.assign(estado, extra);

      for (let i = 0; i < 12; i++) {
        expect((await finalizar(110)).getStatus()).toBe(409);
      }

      expect(fetchFn).not.toHaveBeenCalled();
      expect($transaction).not.toHaveBeenCalled();
    },
  );

  it('cada chamada ao Google tem a sua reserva; o carrinho não reserva', async () => {
    const { carrinho, checkout, finalizar, contador, fetchFn } = loja();

    await carrinho();
    expect(contador).not.toHaveBeenCalled();

    await checkout();
    await finalizar(110);

    expect(contador).toHaveBeenCalledTimes(2);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['cota do dia esgotada', { reservado: false, pausa: false }, 429],
    ['pausa da virada', { reservado: false, pausa: true }, 429],
    ['banco fora do ar', new Error('conexão'), 503],
  ])(
    '%s: nenhuma chamada e nenhum pedido, mesmo insistindo',
    async (_caso, resposta, status) => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const { checkout, finalizar, contador, fetchFn, $transaction } = loja();
      contador.mockImplementation(() =>
        resposta instanceof Error
          ? Promise.reject(resposta)
          : Promise.resolve([resposta]),
      );

      // Mais que o limite por conta: a recusa da loja não vira "muitas tentativas"
      for (let i = 0; i < 12; i++) {
        await expect(checkout()).rejects.toMatchObject({ status });
        expect((await finalizar(110)).getStatus()).toBe(status);
      }

      expect(fetchFn).not.toHaveBeenCalled();
      expect($transaction).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    },
  );

  it('outro endereço no checkout: mais 1', async () => {
    const { checkout, finalizar, fetchFn } = loja();

    await checkout(2);
    await checkout(1);
    await finalizar(110);

    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('preço mudou: 409 TOTAL_ALTERADO e a confirmação somam mais 1', async () => {
    const { estado, checkout, finalizar, fetchFn, $transaction } = loja();

    await checkout();
    estado.preco = 120;

    expect((await finalizar(110)).getResponse()).toMatchObject({
      code: 'TOTAL_ALTERADO',
      total: 130,
    });
    expect($transaction).not.toHaveBeenCalled();
    await finalizar(130);

    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect($transaction).toHaveBeenCalledTimes(1);
  });
});
