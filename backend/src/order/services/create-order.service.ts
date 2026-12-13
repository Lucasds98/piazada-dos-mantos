import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  ProductAvailability,
  StockMovementType,
  TrackingEvent,
  Usuario,
} from '@prisma/client';

import { AddressMapper } from '../../address/address.mapper';
import { FindAddressService } from '../../address/services/find-address.service';
import { FindCartService } from '../../cart/services/find-cart.service';
import { CartItemRulesValidator } from '../../cart/validators/cart-item-rules.validator';
import { PrismaService } from '../../prisma/prisma.service';
import { CalculateShippingService } from '../../shipping/services/calculate-shipping.service';
import {
  ConversaoConfirmadaDto,
  CreateOrderDto,
} from '../dto/create-order.dto';
import {
  orderItemImage,
  resolveOrderItemSku,
  variantLabel,
} from '../order-item.snapshot';
import {
  availableStock,
  prazoDoModo,
} from '../../product-variant-size/sale-mode';
import { ORDER_INCLUDE, OrderMapper } from '../order.mapper';
import { OrderCodeService } from './order-code.service';

type CartItem = Awaited<
  ReturnType<FindCartService['execute']>
>['items'][number];

type ResolvedItem = Awaited<ReturnType<CartItemRulesValidator['resolve']>>;

type Line = ResolvedItem & {
  item: CartItem;
  nomeProduto: string;
  modoVenda: ProductAvailability;
  quantidade: number;
};

// Colisão do código (corrida entre a checagem e o insert): refaz tudo
const MAX_TRANSACTION_ATTEMPTS = 3;

const money = (value: number) => Number(value.toFixed(2));

@Injectable()
export class CreateOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly findCartService: FindCartService,
    private readonly rules: CartItemRulesValidator,
    private readonly findAddressService: FindAddressService,
    private readonly orderCodeService: OrderCodeService,
    private readonly calculateShippingService: CalculateShippingService,
  ) {}

  /**
   * Cria o pedido a partir do carrinho do usuário autenticado.
   * Tudo (estoque, pedido, itens, histórico, pagamento, movimentações e
   * limpeza do carrinho) acontece em UMA transação: qualquer falha desfaz
   * todas as etapas e o carrinho permanece intacto.
   */
  async execute(usuario: Pick<Usuario, 'id' | 'email'>, data: CreateOrderDto) {
    // Endereço precisa ser do próprio usuário (senão 404)
    const address = await this.findAddressService.findOwned(
      usuario.id,
      data.enderecoId,
    );

    const cart = await this.findCartService.execute(usuario.id);

    if (!cart.id || !cart.items.length) {
      throw new BadRequestException('Seu carrinho está vazio.');
    }

    // Revalida cada item e recalcula o preço com as regras do carrinho
    const lines: Line[] = [];

    for (const item of cart.items) {
      // ProductMapper é tipado como any: converte explicitamente
      const nome: unknown = item.product?.nome;
      const nomeProduto = typeof nome === 'string' ? nome : 'Produto';

      if (item.productId === null) {
        throw new ConflictException(
          `${nomeProduto}: este produto não está mais disponível. Remova-o do carrinho.`,
        );
      }

      const resolved = await this.withItemContext(nomeProduto, () =>
        this.rules.resolve({
          productId: item.productId!,
          variantId: item.variantId,
          productSizeId: item.productSizeId,
          patchId: item.patchId,
          personalizacao: item.personalizacao,
          patchNome: item.patchNome,
          patchNumero: item.patchNumero,
          modoVenda: item.modoVenda,
        }),
      );

      lines.push({
        ...resolved,
        item,
        nomeProduto,
        modoVenda: item.modoVenda,
        quantidade: item.quantidade,
      });
    }

    const subtotal = money(
      lines.reduce(
        (sum, line) =>
          sum + this.rules.totalOf(line.price.total, line.quantidade),
        0,
      ),
    );
    const desconto = 0;
    // Frete sempre recalculado aqui (nunca vem de uma cotação anterior)
    const { frete } = await this.calculateShippingService.execute({
      cep: address.cep,
      subtotal,
      itens: lines.reduce((sum, line) => sum + line.quantidade, 0),
    });
    const total = money(subtotal - desconto + frete);

    // Total revisado pelo cliente diferente do recalculado (preço ou frete
    // mudaram): nada é criado e o cliente confirma os novos valores
    if (
      data.totalEsperado !== undefined &&
      data.totalEsperado !== null &&
      Math.round(data.totalEsperado * 100) !== Math.round(total * 100)
    ) {
      throw new ConflictException({
        statusCode: 409,
        code: 'TOTAL_ALTERADO',
        message:
          'O total do pedido mudou desde a sua revisão. Confira os novos valores e confirme para continuar.',
        subtotal,
        frete,
        total,
      });
    }

    const precosAtualizados = lines.some(
      (line) => line.item.valorUnitario !== line.price.total,
    );

    for (let attempt = 1; ; attempt++) {
      try {
        const order = await this.prisma.$transaction(
          (tx) =>
            this.createInTransaction(tx, {
              usuario,
              cartId: cart.id!,
              lines,
              address,
              data,
              subtotal,
              desconto,
              frete,
              total,
            }),
          { timeout: 15000 },
        );

        return { ...OrderMapper.toResponse(order), precosAtualizados };
      } catch (error) {
        // codigo ou codigoAcompanhamento (ambos contêm "codigo")
        const codeCollision =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002' &&
          JSON.stringify(error.meta?.target ?? '').includes('codigo');

        if (codeCollision && attempt < MAX_TRANSACTION_ATTEMPTS) continue;

        throw error;
      }
    }
  }

  private async createInTransaction(
    tx: Prisma.TransactionClient,
    params: {
      usuario: Pick<Usuario, 'id' | 'email'>;
      cartId: number;
      lines: Line[];
      address: Awaited<ReturnType<FindAddressService['findOwned']>>;
      data: CreateOrderDto;
      subtotal: number;
      desconto: number;
      frete: number;
      total: number;
    },
  ) {
    const { usuario, lines, address, data } = params;

    // 1. O carrinho não pode ter mudado desde a validação
    await this.ensureCartUnchanged(tx, usuario.id, lines);

    // 2. Estoque das linhas pronta entrega; o que faltar vira sob encomenda
    //    somente com a confirmação do cliente (409 MODO_ALTERADO)
    const finalLines = await this.applyStockConversions(
      tx,
      lines,
      data.conversoesConfirmadas ?? [],
    );

    const codigo = await this.orderCodeService.nextAvailable(tx);
    const codigoAcompanhamento =
      await this.orderCodeService.nextAvailableTracking(tx);

    // 3. Baixa atômica do estoque (somente linhas pronta entrega)
    const movements = await this.decreaseStock(tx, finalLines, codigo);

    // 4. Pedido + itens (snapshot) + histórico + pagamento
    const order = await tx.order.create({
      data: {
        codigo,
        usuarioId: usuario.id,
        ...AddressMapper.toOrderSnapshot(address),
        subtotal: params.subtotal,
        desconto: params.desconto,
        frete: params.frete,
        total: params.total,
        status: OrderStatus.PENDING,
        observacao: data.observacao ?? null,
        itens: {
          create: finalLines.map((line) => this.toOrderItem(line)),
        },
        historico: {
          create: {
            status: OrderStatus.PENDING,
            descricao: 'Pedido criado.',
            usuario: usuario.email,
          },
        },
        // Acompanhamento: código próprio + "Compra confirmada" (pedido
        // criado; não é confirmação de pagamento). Mesma transação.
        codigoAcompanhamento,
        acompanhamento: {
          create: {
            evento: TrackingEvent.COMPRA_CONFIRMADA,
          },
        },
        pagamento: {
          create: {
            metodo: data.metodoPagamento,
            status: PaymentStatus.PENDING,
            valor: params.total,
          },
        },
      },
      include: ORDER_INCLUDE,
    });

    // 5. Movimentações de venda (referência = código do pedido)
    for (const movement of movements) {
      await tx.stockMovement.create({ data: movement });
    }

    // 6. Por último: remove do carrinho exatamente os itens do pedido
    await this.clearOrderedItems(tx, usuario.id, lines);

    return order;
  }

  /** Itens (id, quantidade, updatedAt) iguais aos validados. */
  private async ensureCartUnchanged(
    tx: Prisma.TransactionClient,
    usuarioId: number,
    lines: Line[],
  ) {
    const current = await tx.cartItem.findMany({
      where: {
        cart: {
          usuarioId,
        },
      },
      select: {
        id: true,
        quantidade: true,
        updatedAt: true,
      },
    });

    const signature = (
      rows: { id: number; quantidade: number; updatedAt: Date }[],
    ) =>
      rows
        .map((row) => `${row.id}:${row.quantidade}:${row.updatedAt.getTime()}`)
        .sort()
        .join('|');

    const expected = signature(
      lines.map(({ item }) => ({
        id: item.id,
        quantidade: item.quantidade,
        updatedAt: new Date(item.updatedAt),
      })),
    );
    // (lines aqui são as linhas do carrinho, antes de qualquer conversão)

    if (signature(current) !== expected) {
      throw new ConflictException(
        'Seu carrinho foi alterado durante a finalização. Revise e tente novamente.',
      );
    }
  }

  /**
   * Baixa condicional por tamanho: só altera a linha se ainda houver estoque
   * disponível (quantidade − reservado). Em pedidos simultâneos pela última
   * unidade, apenas uma transação consegue; a outra recebe 409.
   */
  private async decreaseStock(
    tx: Prisma.TransactionClient,
    lines: Line[],
    codigo: string,
  ) {
    const bySize = new Map<
      number,
      { quantidade: number; reservado: number; nome: string; tamanho: string }
    >();

    for (const line of lines) {
      if (line.modoVenda !== ProductAvailability.PRONTA_ENTREGA) {
        continue;
      }

      const current = bySize.get(line.variantSize.id);

      bySize.set(line.variantSize.id, {
        quantidade: (current?.quantidade ?? 0) + line.quantidade,
        reservado: line.variantSize.estoque?.reservado ?? 0,
        nome: line.nomeProduto,
        tamanho: line.variantSize.size.nome,
      });
    }

    const movements: Prisma.StockMovementUncheckedCreateInput[] = [];

    for (const [variantSizeId, entry] of bySize) {
      const { count } = await tx.stock.updateMany({
        where: {
          variantSizeId,
          // Reservado inalterado + disponível suficiente
          reservado: entry.reservado,
          quantidade: {
            gte: entry.quantidade + entry.reservado,
          },
        },
        data: {
          quantidade: {
            decrement: entry.quantidade,
          },
        },
      });

      if (!count) {
        throw new ConflictException(
          `${entry.nome}: estoque insuficiente para o tamanho ${entry.tamanho}.`,
        );
      }

      const stock = await tx.stock.findUniqueOrThrow({
        where: {
          variantSizeId,
        },
      });

      movements.push({
        stockId: stock.id,
        tipo: StockMovementType.SALE,
        // Mesmo padrão do ADJUSTMENT: variação (depois − antes)
        quantidade: -entry.quantidade,
        quantidadeAntes: stock.quantidade + entry.quantidade,
        quantidadeDepois: stock.quantidade,
        observacao: `Venda — pedido ${codigo}.`,
        referencia: codigo,
      });
    }

    return movements;
  }

  /** Snapshot completo do item no momento da compra. */
  private toOrderItem(
    line: Line,
  ): Prisma.OrderItemUncheckedCreateWithoutOrderInput {
    const { item, variant, variantSize, price } = line;
    const productSku: unknown = item.product?.sku;

    const { sku } = resolveOrderItemSku({
      productId: item.productId!,
      variantId: variant.id,
      productSizeId: variantSize.id,
      sizeSku: variantSize.sku,
      variantSku: variant.sku,
      productSku: typeof productSku === 'string' ? productSku : null,
    });

    return {
      productId: item.productId,
      variantId: variant.id,
      productSizeId: variantSize.id,
      nomeProduto: line.nomeProduto,
      variante: variantLabel(variant),
      tamanho: variantSize.size.nome,
      sku,
      imagem: orderItemImage({
        variantImages: item.variant.images,
        product: item.product,
      }),
      quantidade: line.quantidade,
      precoUnitario: price.total,
      subtotal: this.rules.totalOf(price.total, line.quantidade),
      // patchId é só referência histórica; nome/preço ficam copiados
      patchId: item.patchId,
      nomePatch: item.patch?.nome ?? null,
      precoPatch: item.patchId ? price.adicionalPatch : null,
      personalizacao: item.personalizacao,
      patchNome: item.personalizacao ? item.patchNome : null,
      patchNumero: item.personalizacao ? item.patchNumero : null,
      modoVenda: line.modoVenda,
      prazoDias: prazoDoModo(line.modoVenda, variant.prazoDias),
    };
  }

  /**
   * Confere o estoque das linhas pronta entrega (lido na transação). Se faltar
   * e o tamanho aceitar encomenda, as unidades faltantes viram sob encomenda
   * SOMENTE se o cliente confirmou exatamente essa conversão; senão 409
   * MODO_ALTERADO com o detalhe (nada é criado). Sem encomenda: 409 de estoque.
   * Devolve as linhas finais do pedido (uma linha pode virar PE + SE).
   */
  private async applyStockConversions(
    tx: Prisma.TransactionClient,
    lines: Line[],
    confirmadas: ConversaoConfirmadaDto[],
  ): Promise<Line[]> {
    const bySize = new Map<number, Line[]>();

    for (const line of lines) {
      if (line.modoVenda !== ProductAvailability.PRONTA_ENTREGA) continue;

      bySize.set(line.variantSize.id, [
        ...(bySize.get(line.variantSize.id) ?? []),
        line,
      ]);
    }

    const stocks = await tx.stock.findMany({
      where: {
        variantSizeId: {
          in: [...bySize.keys()],
        },
      },
    });

    // itemId → unidades que precisam ir para sob encomenda
    const conversions = new Map<number, number>();

    for (const [variantSizeId, sizeLines] of bySize) {
      const livre = availableStock(
        stocks.find((stock) => stock.variantSizeId === variantSizeId),
      );
      const pedido = sizeLines.reduce((sum, line) => sum + line.quantidade, 0);
      let falta = pedido - livre;

      if (falta <= 0) continue;

      const { variantSize, nomeProduto } = sizeLines[0];

      if (!variantSize.aceitaEncomenda) {
        throw new ConflictException(
          livre === 0
            ? `${nomeProduto}: sem estoque disponível para o tamanho ${variantSize.size.nome}.`
            : `${nomeProduto}: estoque insuficiente para o tamanho ${variantSize.size.nome}. Disponível: ${livre}.`,
        );
      }

      // As últimas linhas do tamanho são convertidas primeiro
      for (const line of [...sizeLines].reverse()) {
        if (falta === 0) break;

        const parte = Math.min(line.quantidade, falta);

        conversions.set(line.item.id, parte);
        falta -= parte;
      }
    }

    if (!conversions.size) return lines;

    const confirmed = new Map(
      confirmadas.map((item) => [item.itemId, item.quantidadeEncomenda]),
    );
    const sameAsConfirmed =
      confirmed.size === conversions.size &&
      [...conversions].every(
        ([itemId, parte]) => confirmed.get(itemId) === parte,
      );

    if (!sameAsConfirmed) {
      throw new ConflictException({
        statusCode: 409,
        code: 'MODO_ALTERADO',
        message:
          'O estoque de alguns itens acabou. Eles podem ser enviados sob encomenda, com o prazo indicado. Confirme para continuar.',
        itens: lines
          .filter((line) => conversions.has(line.item.id))
          .map((line) => {
            const quantidadeEncomenda = conversions.get(line.item.id)!;

            return {
              itemId: line.item.id,
              nomeProduto: line.nomeProduto,
              variante: variantLabel(line.variant),
              tamanho: line.variantSize.size.nome,
              quantidade: line.quantidade,
              quantidadeProntaEntrega: line.quantidade - quantidadeEncomenda,
              quantidadeEncomenda,
              prazoDias: line.variant.prazoDias,
            };
          }),
      });
    }

    return lines.flatMap((line) => {
      const parte = conversions.get(line.item.id) ?? 0;

      if (!parte) return [line];

      const encomenda = {
        ...line,
        modoVenda: ProductAvailability.SOB_ENCOMENDA,
        quantidade: parte,
      };

      return parte === line.quantidade
        ? [encomenda]
        : [{ ...line, quantidade: line.quantidade - parte }, encomenda];
    });
  }

  /** Remove os itens do pedido; se algum já não existir, desfaz tudo. */
  private async clearOrderedItems(
    tx: Prisma.TransactionClient,
    usuarioId: number,
    lines: Line[],
  ) {
    const ids = [...new Set(lines.map((line) => line.item.id))];

    const { count } = await tx.cartItem.deleteMany({
      where: {
        id: {
          in: ids,
        },
        cart: {
          usuarioId,
        },
      },
    });

    if (count !== ids.length) {
      throw new ConflictException(
        'Seu carrinho foi alterado durante a finalização. Revise e tente novamente.',
      );
    }
  }

  /** Prefixa erros de validação com o nome do produto do item. */
  private async withItemContext<T>(
    nomeProduto: string,
    action: () => Promise<T>,
  ): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (error instanceof HttpException) {
        const response = error.getResponse();
        const message =
          typeof response === 'object' && 'message' in response
            ? response.message
            : response;

        if (typeof message === 'string') {
          throw new HttpException(
            `${nomeProduto}: ${message}`,
            error.getStatus(),
          );
        }
      }

      throw error;
    }
  }
}
