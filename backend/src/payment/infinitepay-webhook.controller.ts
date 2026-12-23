import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Post,
} from '@nestjs/common';

import { ConfirmPaymentService } from './services/confirm-payment.service';

/**
 * Webhook da InfinitePay (público: a InfinitePay não envia token nem
 * assinatura). O corpo é tratado como não confiável: só os identificadores
 * são usados, e o pagamento é confirmado exclusivamente pelo payment_check.
 *
 * Respostas (documentação: 2xx = recebido; outro código = reenvio; 400 para
 * erros): 200 processado; 400 dados inválidos ou pedido desconhecido;
 * 503 InfinitePay indisponível ou integração não configurada (reenvio).
 * O corpo da resposta não revela o resultado.
 */
@Controller('payments/infinitepay')
export class InfinitePayWebhookController {
  constructor(private readonly confirmPaymentService: ConfirmPaymentService) {}

  @Post('webhook')
  @HttpCode(200)
  async receive(@Body() body: unknown) {
    const data =
      body && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};

    try {
      await this.confirmPaymentService.verify(
        {
          orderNsu: data.order_nsu as string,
          transactionNsu: data.transaction_nsu as string,
          slug: data.invoice_slug as string,
          receiptUrl:
            typeof data.receipt_url === 'string' ? data.receipt_url : null,
        },
        'webhook',
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new BadRequestException('Notificação inválida.');
      }

      throw error;
    }

    return { recebido: true };
  }
}
