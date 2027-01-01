import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import {
  ORDER_NOTIFICATION_CONFIG,
  type OrderNotificationConfig,
} from '../order-notification.config';
import { itemsOf } from '../order-notification.content';
import { REENVIAVEIS } from '../order-notification.rules';

/** Só a primeira letra e o domínio: identifica sem expor o endereço. */
const mask = (email: string) => email.replace(/^(.)[^@]*/, '$1•••');

/** ADMIN: aviso de encomenda do pedido com o histórico de envios. */
@Injectable()
export class FindOrderNotificationService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ORDER_NOTIFICATION_CONFIG)
    private readonly config: OrderNotificationConfig,
  ) {}

  async execute(orderId: number) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        avisoEncomenda: {
          include: { registros: { orderBy: { id: 'asc' } } },
        },
      },
    });

    if (!order) throw new NotFoundException('Pedido não encontrado.');

    const { ativo, email } = this.config;
    const aviso = order.avisoEncomenda;

    return {
      ativo,
      configurado: email !== null,
      destinatario: email && mask(email.destino),
      aviso: aviso && {
        id: aviso.id,
        status: aviso.status,
        itens: itemsOf(aviso.conteudo),
        erro: aviso.erro,
        proximaTentativaEm: aviso.proximaTentativaEm,
        enviadoEm: aviso.enviadoEm,
        createdAt: aviso.createdAt,
        podeReenviar:
          ativo && email !== null && REENVIAVEIS.includes(aviso.status),
        tentativas: aviso.registros.map((registro) => ({
          id: registro.id,
          origem: registro.origem,
          usuario: registro.usuario,
          resultado: registro.resultado,
          erroCodigo: registro.erroCodigo,
          erro: registro.erro,
          createdAt: registro.createdAt,
          finalizadaEm: registro.finalizadaEm,
        })),
      },
    };
  }
}
