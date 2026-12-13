-- AlterTable
ALTER TABLE "public"."stock_movements" ADD COLUMN     "registradoPor" TEXT;

-- CreateIndex
CREATE INDEX "stock_movements_stockId_createdAt_idx" ON "public"."stock_movements"("stockId", "createdAt");

-- Integridade do estoque (Prisma não representa CHECK no schema)
ALTER TABLE "public"."stocks" ADD CONSTRAINT "stocks_quantidade_check" CHECK ("quantidade" >= 0);
ALTER TABLE "public"."stocks" ADD CONSTRAINT "stocks_reservado_check" CHECK ("reservado" >= 0);
ALTER TABLE "public"."stocks" ADD CONSTRAINT "stocks_reservado_quantidade_check" CHECK ("reservado" <= "quantidade");
