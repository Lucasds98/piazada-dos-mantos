import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { ORDER_INCLUDE, OrderMapper } from '../../order/order.mapper';
import { PrismaService } from '../../prisma/prisma.service';
import { VerifyPaymentDto } from '../dto/verify-payment.dto';
import { ConfirmPaymentService } from './confirm-payment.service';

/**
 * Retorno do cliente após o checkout. Os parâmetros do navegador só
 * identificam a transação: quem decide é o payment_check (servidor).
 * O order_nsu usado é sempre o gravado no pedido do próprio cliente.
 */
@Injectable()
export class VerifyOrderPaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly confirmPaymentService: ConfirmPaymentService,
  ) {}

  async execute(
    usuario: Pick<Usuario, 'id'>,
    orderId: number,
    data: VerifyPaymentDto,
  ) {
    const owned = await this.prisma.order.findFirst({
      where: { id: orderId, usuarioId: usuario.id },
      select: { pagamento: { select: { gatewayOrderNsu: true } } },
    });

    if (!owned) throw new NotFoundException('Pedido não encontrado.');

    const orderNsu = owned.pagamento?.gatewayOrderNsu;

    if (!orderNsu) {
      throw new ConflictException(
        'Este pedido ainda não tem pagamento online iniciado.',
      );
    }

    if (data.order_nsu && data.order_nsu !== orderNsu) {
      throw new BadRequestException(
        'Os dados de retorno não são deste pedido.',
      );
    }

    const { resultado } = await this.confirmPaymentService.verify(
      { orderNsu, transactionNsu: data.transaction_nsu, slug: data.slug },
      'retorno',
    );

    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });

    return { resultado, pedido: OrderMapper.toResponse(order) };
  }
}
