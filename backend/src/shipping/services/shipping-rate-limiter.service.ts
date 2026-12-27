import { createHash } from 'node:crypto';

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
const HORA = 60 * MINUTO;

/**
 * Limites de consultas de rota por cliente. A cotação e a criação do pedido
 * têm contagens separadas: quem cotou muito ainda consegue finalizar.
 */
export const LIMITES_CONSULTA = Object.freeze([
  { maximo: 10, janelaMs: 10 * MINUTO },
  { maximo: 40, janelaMs: 24 * HORA },
]);

/** Intervalo mínimo entre cotações do mesmo destino. */
export const INTERVALO_MESMO_DESTINO_MS = 5 * SEGUNDO;

/** Acima deste número de clientes em memória, os vencidos são descartados. */
const LIMPAR_ACIMA_DE = 1000;

const MAIOR_JANELA_MS = Math.max(...LIMITES_CONSULTA.map((l) => l.janelaMs));

export interface ClienteConsulta {
  usuarioId: number;
  origem: 'cotacao' | 'pedido';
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
 * Fica em memória, por processo: reinício zera a contagem e, com mais de uma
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
    this.registrar(cliente, chave, resumo);

    const consulta = consultar();

    this.emAndamento.set(chaveConsulta, consulta);

    try {
      return await consulta;
    } finally {
      this.emAndamento.delete(chaveConsulta);
    }
  }

  private registrar(cliente: ClienteConsulta, chave: string, destino: string) {
    const agora = Date.now();

    if (this.historico.size > LIMPAR_ACIMA_DE) this.limparVencidos(agora);

    const consultas = (this.historico.get(chave) ?? []).filter(
      ({ em }) => em > agora - MAIOR_JANELA_MS,
    );

    // Em cada janela, a n-ésima consulta mais recente precisa vencer; vale a
    // maior espera
    const esperaLimite = Math.max(
      ...LIMITES_CONSULTA.map(({ maximo, janelaMs }) => {
        const limitante = consultas.at(-maximo);

        return limitante ? limitante.em + janelaMs - agora : 0;
      }),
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
      const espera = ultima
        ? ultima.em + INTERVALO_MESMO_DESTINO_MS - agora
        : 0;

      if (espera > 0) {
        throw this.recusa(
          espera,
          `Você acabou de calcular o frete para este endereço. Aguarde ${tempo(espera)} e tente novamente.`,
        );
      }
    }

    this.historico.set(chave, [...consultas, { em: agora, destino }]);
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
