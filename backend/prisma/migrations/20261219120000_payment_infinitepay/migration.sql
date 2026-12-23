-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "checkoutUrl" TEXT,
ADD COLUMN     "comprovanteUrl" TEXT,
ADD COLUMN     "gatewayOrderNsu" TEXT,
ADD COLUMN     "gatewaySlug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "payments_gatewayOrderNsu_key" ON "payments"("gatewayOrderNsu");
