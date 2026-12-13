import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { UpdateCarrierTrackingDto } from '../dto/update-carrier-tracking.dto';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';

@Injectable()
export class UpdateCarrierTrackingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Atualiza o rastreio externo (transportadora, código e previsão). Não
   * altera status, não mexe na timeline Piazada e não envia e-mail.
   */
  async execute(orderId: number, data: UpdateCarrierTrackingDto) {
    const changes = {
      ...(data.transportadora !== undefined && {
        transportadora: data.transportadora,
      }),
      ...(data.codigoRastreio !== undefined && {
        codigoRastreio: data.codigoRastreio,
      }),
      ...(data.previsaoEntrega !== undefined && {
        previsaoEntrega: this.toDate(data.previsaoEntrega),
      }),
    };

    if (!Object.keys(changes).length) {
      throw new BadRequestException(
        'Informe a transportadora, o código de rastreio ou a previsão de entrega.',
      );
    }

    const existing = await this.prisma.order.findUnique({
      where: {
        id: orderId,
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      throw new NotFoundException('Pedido não encontrado.');
    }

    const order = await this.prisma.order.update({
      where: {
        id: orderId,
      },
      data: changes,
      include: ORDER_INCLUDE,
    });

    return OrderMapper.toResponse(order, { withCliente: true });
  }

  /**
   * AAAA-MM-DD → meio-dia UTC (o dia não muda ao exibir no fuso de
   * Brasília). Datas inexistentes (ex.: 2026-02-30) são recusadas.
   */
  private toDate(value: string | null) {
    if (value === null) return null;

    const date = new Date(`${value}T12:00:00.000Z`);

    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(
        'Previsão de entrega inválida. Use uma data existente (AAAA-MM-DD).',
      );
    }

    return date;
  }
}
