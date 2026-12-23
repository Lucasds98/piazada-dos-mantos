-- Expiração automática de pedidos não pagos e cancelamento pelo cliente

-- CreateEnum
CREATE TYPE "CancellationReason" AS ENUM ('MANUAL', 'CLIENTE', 'EXPIRACAO');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "canceladoEm" TIMESTAMP(3),
ADD COLUMN     "expiraEm" TIMESTAMP(3),
ADD COLUMN     "motivoCancelamento" "CancellationReason";

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "linkValidoAte" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "orders_status_expiraEm_idx" ON "orders"("status", "expiraEm");

-- Backfill: pedidos abertos recebem o prazo contado da criação
-- (cartão de crédito 24 h; Pix e demais formas 2 h)
UPDATE "orders" AS o
SET "expiraEm" = o."createdAt" + CASE
    WHEN p."metodo" = 'CREDIT_CARD' THEN INTERVAL '24 hours'
    ELSE INTERVAL '2 hours'
  END
FROM "payments" AS p
WHERE p."orderId" = o."id"
  AND o."status" IN ('PENDING', 'WAITING_PAYMENT')
  AND o."expiraEm" IS NULL;

UPDATE "orders"
SET "expiraEm" = "createdAt" + INTERVAL '2 hours'
WHERE "status" IN ('PENDING', 'WAITING_PAYMENT')
  AND "expiraEm" IS NULL;

-- Backfill: até aqui só o admin cancelava pedidos
UPDATE "orders" AS o
SET "motivoCancelamento" = 'MANUAL',
    "canceladoEm" = COALESCE(
      (
        SELECT MIN(h."createdAt")
        FROM "order_history" AS h
        WHERE h."orderId" = o."id"
          AND h."status" = 'CANCELED'
      ),
      o."updatedAt"
    )
WHERE o."status" = 'CANCELED'
  AND o."motivoCancelamento" IS NULL;

-- Devolução de estoque única por pedido e linha de estoque (o Prisma não
-- representa índice parcial no schema: existe só nesta migration)
CREATE UNIQUE INDEX "stock_movements_devolucao_pedido_key"
ON "stock_movements"("referencia", "stockId")
WHERE "tipo" = 'CANCELED_ORDER' AND "referencia" IS NOT NULL;
