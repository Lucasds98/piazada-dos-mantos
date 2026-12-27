import { createHash } from 'node:crypto';

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';

import {
  ConsultaNaoRealizadaException,
  type OrigemConsulta,
} from '../route-distance.resolver';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const HORA = 60 * MINUTO;

/**
 * Limites de consultas de rota por cliente. A cotação e a criação do pedido
 * têm contagens separadas: quem cotou muito ainda consegue finalizar.
 */
export const LIMITES_CONSULTA = Object.freeze([
  { maximo: 5, janelaMs: 10 * MINUTO },
  { maximo: 8, janelaMs: 24 * HORA },
]);

/** Cotações e pedidos somados: uma conta não gasta a cota diária da loja. */
export const LIMITE_COMBINADO = Object.freeze({
  maximo: 10,
  janelaMs: 24 * HORA,
});

/** Intervalo mínimo entre cotações do mesmo destino. */
export const INTERVALO_MESMO_DESTINO_MS = 5 * SEGUNDO;

/** Acima deste número de clientes em memória, os vencidos são descartados. */
const LIMPAR_ACIMA_DE = 1000;

const MAIOR_JANELA_MS = Math.max(
  LIMITE_COMBINADO.janelaMs,
  ...LIMITES_CONSULTA.map((l) => l.janelaMs),
);

export interface ClienteConsulta {
  usuarioId: number;
  origem: OrigemConsulta;
}

interface Consulta {
  em: number;
  destino: string;
}

const plural = (valor: number, singular: string) =>
  `${valor} ${singular}${valor === 1 ? '' : 's'}`;

function tempo(ms: number) {
  const segundos = Math.max(1, Math.ceil(ms / SEGUNDO));

  if (segundos < 60) return plural(segundos, 'segundo');

  const minutos = Math.ceil(segundos / 60);

  return minutos < 60
    ? plural(minutos, 'minuto')
    : plural(Math.ceil(minutos / 60), 'hora');
}

/**
 * Protege a cota do provedor de rota (cada consulta é faturável). Conta só o
 * que chegaria ao provedor: CEP inválido e outra cidade não entram.
 *   - consultas iguais e simultâneas do cliente compartilham a mesma resposta;
 *   - o mesmo destino só pode ser cotado de novo após um intervalo curto;
 *   - acima dos limites → 429 com o tempo de espera, que vence sozinho.
 *
 * O teto da loja inteira é outro: ShippingDailyQuota, gravado no banco. Fica em memória, por processo: reinício zera a contagem e, com mais de uma
 * instância da API, cada uma conta separado. Guarda só o resumo (hash) do
 * destino e nunca a resposta do provedor.
 */
@Injectable()
export class ShippingRateLimiter {
  private readonly logger = new Logger(ShippingRateLimiter.name);
  private readonly historico = new Map<string, Consulta[]>();
  private readonly emAndamento = new Map<string, Promise<number>>();

  async executar(
    cliente: ClienteConsulta,
    destino: string,
    consultar: () => Promise<number>,
  ): Promise<number> {
    const chave = `${cliente.origem}:${cliente.usuarioId}`;
    const resumo = createHash('sha256').update(destino).digest('hex');
    const chaveConsulta = `${chave}:${resumo}`;
    const pendente = this.emAndamento.get(chaveConsulta);

    if (pendente) return pendente;

    // Registra antes de consultar: requisições paralelas não furam o limite,
    // e uma consulta que falhou também conta (pode ter sido cobrada)
    const registro = this.registrar(cliente, chave, resumo);

    const consulta = consultar();

    this.emAndamento.set(chaveConsulta, consulta);

    try {
      return await consulta;
    } catch (error) {
      // Cota da loja, pausa ou banco: não chegou ao provedor, o cliente não
      // perde uma tentativa por isso
      if (error instanceof ConsultaNaoRealizadaException) {
        this.historico.set(
          chave,
          (this.historico.get(chave) ?? []).filter((c) => c !== registro),
        );
      }

      throw error;
    } finally {
      this.emAndamento.delete(chaveConsulta);
    }
  }

  private registrar(cliente: ClienteConsulta, chave: string, destino: string) {
    const agora = Date.now();

    if (this.historico.size > LIMPAR_ACIMA_DE) this.limparVencidos(agora);

    const consultas = this.recentes(chave, agora);
    const outraOrigem = cliente.origem === 'pedido' ? 'cotacao' : 'pedido';
    const somadas = [
      ...consultas,
      ...this.recentes(`${outraOrigem}:${cliente.usuarioId}`, agora),
    ].sort((a, b) => a.em - b.em);

    // Em cada janela, a n-ésima consulta mais recente precisa vencer; vale a
    // maior espera
    const espera = (
      lista: Consulta[],
      { maximo, janelaMs }: { maximo: number; janelaMs: number },
    ) => {
      const limitante = lista.at(-maximo);

      return limitante ? limitante.em + janelaMs - agora : 0;
    };
    const esperaLimite = Math.max(
      espera(somadas, LIMITE_COMBINADO),
      ...LIMITES_CONSULTA.map((limite) => espera(consultas, limite)),
    );

    if (esperaLimite > 0) {
      // Só origem e ID da conta: nunca o CEP nem o endereço
      this.logger.warn(`Limite de consultas de frete atingido (${chave}).`);

      throw this.recusa(
        esperaLimite,
        cliente.origem === 'pedido'
          ? `Foram muitas tentativas de finalizar a compra. Tente novamente em ${tempo(esperaLimite)} ou fale com a loja pelo WhatsApp.`
          : `Você já calculou o frete muitas vezes. Tente novamente em ${tempo(esperaLimite)} ou fale com a loja pelo WhatsApp.`,
      );
    }

    // Só na cotação: o pedido pode ser reenviado logo em seguida para
    // confirmar um novo total ou itens sob encomenda
    if (cliente.origem === 'cotacao') {
      const ultima = consultas.findLast((c) => c.destino === destino);
      const esperaDestino = ultima
        ? ultima.em + INTERVALO_MESMO_DESTINO_MS - agora
        : 0;

      if (esperaDestino > 0) {
        throw this.recusa(
          esperaDestino,
          `Você acabou de calcular o frete para este endereço. Aguarde ${tempo(esperaDestino)} e tente novamente.`,
        );
      }
    }

    const registro: Consulta = { em: agora, destino };

    this.historico.set(chave, [...consultas, registro]);

    return registro;
  }

  private recentes(chave: string, agora: number) {
    return (this.historico.get(chave) ?? []).filter(
      ({ em }) => em > agora - MAIOR_JANELA_MS,
    );
  }

  private recusa(esperaMs: number, message: string) {
    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: 'LIMITE_CONSULTAS_FRETE',
        message,
        aguardarSegundos: Math.ceil(esperaMs / SEGUNDO),
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private limparVencidos(agora: number) {
    for (const [chave, consultas] of this.historico) {
      const ultima = consultas.at(-1);

      if (!ultima || ultima.em <= agora - MAIOR_JANELA_MS) {
        this.historico.delete(chave);
      }
    }
  }
}
