import { HttpException, Logger } from '@nestjs/common';

import { ConsultaNaoRealizadaException } from '../route-distance.resolver';
import {
  ClienteConsulta,
  ShippingRateLimiter,
} from './shipping-rate-limiter.service';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

const COTACAO: ClienteConsulta = { usuarioId: 1, origem: 'cotacao' };
const PEDIDO: ClienteConsulta = { usuarioId: 1, origem: 'pedido' };

const ENDERECO = 'Rua Secreta, 123, 80010-000';

describe('ShippingRateLimiter', () => {
  let limiter: ShippingRateLimiter;
  let consultar: jest.Mock<Promise<number>>;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    limiter = new ShippingRateLimiter();
    consultar = jest.fn(() => Promise.resolve(3000));
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const executar = (destino: string, cliente = COTACAO) =>
    limiter.executar(cliente, destino, consultar);

  /** Corpo do 429. */
  const recusa = async (destino: string, cliente = COTACAO) => {
    const error: unknown = await executar(destino, cliente).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);

    return (error as HttpException).getResponse() as {
      code: string;
      message: string;
      aguardarSegundos: number;
    };
  };

  /** n consultas em destinos diferentes, uma por segundo. */
  const consultas = async (n: number, cliente = COTACAO) => {
    for (let i = 0; i < n; i++) {
      await executar(`destino ${i}`, cliente);
      jest.advanceTimersByTime(1000);
    }
  };

  it('devolve a distância do provedor', async () => {
    await expect(executar('a')).resolves.toBe(3000);
  });

  it('5 consultas passam; a 6ª em 10 minutos é recusada sem consultar', async () => {
    await consultas(5);

    await expect(recusa('novo')).resolves.toEqual({
      statusCode: 429,
      code: 'LIMITE_CONSULTAS_FRETE',
      message:
        'Você já calculou o frete muitas vezes. Tente novamente em 10 minutos ou fale com a loja pelo WhatsApp.',
      aguardarSegundos: 595,
    });
    expect(consultar).toHaveBeenCalledTimes(5);
  });

  it('o bloqueio vence sozinho e insistir não o prolonga', async () => {
    await consultas(5); // a 1ª há 5 s

    jest.advanceTimersByTime(10 * MINUTO - 5000 - 1);
    await recusa('novo');
    await recusa('novo');
    jest.advanceTimersByTime(1);

    await expect(executar('novo')).resolves.toBe(3000);
  });

  it('8 em 24 horas: a 9ª é recusada e liberada quando a janela anda', async () => {
    await consultas(5);
    jest.advanceTimersByTime(10 * MINUTO);
    await consultas(3);

    const { message } = await recusa('novo');

    expect(message).toContain('Tente novamente em 24 horas');
    expect(consultar).toHaveBeenCalledTimes(8);

    jest.advanceTimersByTime(24 * HORA);
    await expect(executar('novo')).resolves.toBe(3000);
  });

  it('10 em 24 horas somando cotações e pedidos', async () => {
    await consultas(5);
    await consultas(3, PEDIDO);
    jest.advanceTimersByTime(10 * MINUTO);
    await consultas(2, PEDIDO); // 5 cotações + 5 pedidos

    // Nenhum dos dois chegou a 8, mas a conta chegou a 10
    expect((await recusa('novo', PEDIDO)).message).toContain('24 horas');
    expect((await recusa('novo')).message).toContain('24 horas');
    expect(consultar).toHaveBeenCalledTimes(10);

    // Outra conta não é afetada
    await expect(
      executar('novo', { usuarioId: 2, origem: 'cotacao' }),
    ).resolves.toBe(3000);
  });

  it('recusa sem chegar ao provedor não gasta tentativa nem exige intervalo', async () => {
    consultar.mockRejectedValue(
      new ConsultaNaoRealizadaException('sem cota', 429),
    );

    for (let i = 0; i < 20; i++) {
      await expect(executar('a')).rejects.toThrow('sem cota');
    }

    consultar.mockResolvedValue(3000);
    await expect(executar('a')).resolves.toBe(3000);
  });

  it('mesmo destino: espera 5 segundos; outro destino passa na hora', async () => {
    await executar('a');
    jest.advanceTimersByTime(2000);

    await expect(recusa('a')).resolves.toMatchObject({
      message:
        'Você acabou de calcular o frete para este endereço. Aguarde 3 segundos e tente novamente.',
      aguardarSegundos: 3,
    });
    await expect(executar('b')).resolves.toBe(3000);
    // Intercalar outro destino não dispensa a espera do primeiro
    await recusa('a');

    jest.advanceTimersByTime(3000);
    await expect(executar('a')).resolves.toBe(3000);
    expect(consultar).toHaveBeenCalledTimes(3);
  });

  it('consultas iguais e simultâneas viram uma só; depois não há cache', async () => {
    await expect(
      Promise.all([executar('a'), executar('a'), executar('a')]),
    ).resolves.toEqual([3000, 3000, 3000]);
    expect(consultar).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(5000);
    await executar('a');
    expect(consultar).toHaveBeenCalledTimes(2);
  });

  it('requisições paralelas para destinos diferentes não furam o limite', async () => {
    const resultados = await Promise.allSettled(
      Array.from({ length: 30 }, (_, i) => executar(`destino ${i}`)),
    );

    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    expect(consultar).toHaveBeenCalledTimes(5);
  });

  it('falha do provedor é repassada, conta no limite e não fica presa', async () => {
    consultar.mockRejectedValue(new Error('rota'));

    for (let i = 0; i < 5; i++) {
      await expect(executar('a')).rejects.toThrow('rota');
      jest.advanceTimersByTime(5000);
    }

    await recusa('a');
    expect(consultar).toHaveBeenCalledTimes(5);
  });

  it('clientes são independentes', async () => {
    await consultas(5);
    await recusa('novo');

    await expect(
      executar('novo', { usuarioId: 2, origem: 'cotacao' }),
    ).resolves.toBe(3000);
  });

  it('esgotar as cotações não impede finalizar; o pedido tem limite próprio', async () => {
    await consultas(5);
    await recusa('novo');

    // Reenvio imediato (confirmar novo total) não tem intervalo mínimo
    for (let i = 0; i < 4; i++) await executar('a', PEDIDO);

    // 5 cotações + 5 pedidos: vale a maior espera (a do limite somado)
    await executar('a', PEDIDO);

    const { message } = await recusa('a', PEDIDO);
    expect(message).toMatch(
      /^Foram muitas tentativas de finalizar a compra\. .*24 horas/,
    );
  });

  it('nem o log nem a resposta trazem o endereço', async () => {
    for (let i = 0; i < 5; i++) {
      await executar(ENDERECO);
      jest.advanceTimersByTime(5000);
    }

    const corpo = await recusa(ENDERECO);

    expect(JSON.stringify(corpo)).not.toMatch(/Secreta|80010/);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'Limite de consultas de frete atingido (cotacao:1).',
    );
  });

  it('a memória não guarda clientes vencidos nem o endereço em texto', async () => {
    const historico = (
      limiter as unknown as { historico: Map<string, unknown> }
    ).historico;

    for (let usuarioId = 1; usuarioId <= 1001; usuarioId++) {
      await executar(ENDERECO, { usuarioId, origem: 'cotacao' });
    }

    expect(JSON.stringify([...historico])).not.toContain('Secreta');

    jest.advanceTimersByTime(24 * HORA);
    await executar(ENDERECO);
    expect(historico.size).toBe(1);
  });
});
